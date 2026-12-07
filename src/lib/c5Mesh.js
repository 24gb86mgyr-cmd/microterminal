// The C5's ESP-BLE-Mesh side: a node that joins the mesh with the desk's keys,
// listens on a vendor model and relays what it hears to the dashboard
// (telemetry kind "mesh") while keeping the UART line for the Cardputer.
// Built against the ESP-IDF 5.x BLE Mesh API — ESP-IDF, not Arduino, because
// BLE Mesh is not in the Arduino core.

const hexList = (bytes) => bytes.map((byte) => `0x${byte.toString(16).padStart(2, "0")}`).join(", ");

function fnv(seed) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

// A 16-byte key that is stable for a given passphrase, so the same desk config
// always yields the same net/app keys. A real 32-hex-char psk is used verbatim.
function deriveKey(seed, salt) {
  let state = fnv(`${salt}:${seed}`);
  const out = [];
  for (let i = 0; i < 16; i += 1) {
    state = Math.imul(state ^ (i + 1), 0x01000193) >>> 0;
    out.push(state & 0xff);
  }
  return out;
}

export function meshKeys(psk) {
  const seed = String(psk || "").trim();
  const clean = seed.replace(/[^0-9a-f]/gi, "");
  const verbatim = clean.length === 32 ? clean.match(/../g).map((pair) => parseInt(pair, 16)) : null;
  const net = verbatim || deriveKey(seed || "night-heron", "net");
  const app = verbatim || deriveKey(seed || "night-heron", "app");
  return {
    net,
    app,
    netHex: net.map((byte) => byte.toString(16).padStart(2, "0")).join(""),
    appHex: app.map((byte) => byte.toString(16).padStart(2, "0")).join(""),
    group: 0xc000 + (fnv(`${seed}:group`) % 0x0fff),
  };
}

export function buildC5MeshSketch({
  deviceKey = "",
  ssid = "",
  pass = "",
  baseUrl = "",
  nodeName = "",
  psk = "",
  region = "",
  preset = "",
  channelName = "",
} = {}) {
  const keys = meshKeys(psk);
  const key = String(deviceKey || "").trim() || "REPLACE_WITH_DEVICE_KEY";
  const network = String(ssid || "").trim() || "REPLACE_WITH_SSID";
  const secret = String(pass || "").trim();
  const base = String(baseUrl || "").trim().replace(/\/+$/, "") || "https://micro-ticker-flow.base44.app";
  const name = String(nodeName || "").trim() || "nh-c5-mesh";
  const group = `0x${keys.group.toString(16).toUpperCase()}`;
  const cstr = (value) => JSON.stringify(String(value ?? ""));

  return `// NIGHT HERON C5 - ESP-BLE-Mesh bridge
// Build: ESP-IDF 5.x, target esp32c5
//   idf.py set-target esp32c5 && idf.py build flash monitor
//
// Role: BLE Mesh node (PB-ADV + PB-GATT) with a vendor model. Provision it once
// from any provisioner (ESP BLE Mesh app, another C5) using the net key and app
// key below; static OOB is the net key, so the keys cannot be guessed by a
// stranger who is merely in radio range.
//
// What it does with a frame:
//   hears   vendor TAPE/CMD -> POST /functions/deviceTelemetry kind "mesh"
//           and prints "MESH RX <addr> <text>" on the UART for the S3
//   sends   the desk writes "MESH SEND <text>" on the UART, the model publishes
//           it to whatever publish address the provisioner configured
//
// Region ${region || "—"} / preset ${preset || "—"} / channel ${channelName || "—"} describe
// the LoRa side of this mesh; the keys and group here are what make the BLE
// Mesh network joinable.
//
// The keys below are derived from this desk's mesh passphrase. Treat the file as
// a credential: it also carries the Wi-Fi password and the device key.

#include <stdio.h>
#include <string.h>
#include <stdint.h>
#include <stdlib.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "esp_log.h"
#include "esp_event.h"
#include "esp_netif.h"
#include "esp_wifi.h"
#include "esp_http_client.h"
#include "esp_bt.h"
#include "esp_bt_main.h"
#include "nvs_flash.h"
#include "esp_ble_mesh_defs.h"
#include "esp_ble_mesh_common_api.h"
#include "esp_ble_mesh_provisioning_api.h"
#include "esp_ble_mesh_networking_api.h"
#include "esp_ble_mesh_config_model_api.h"

static const char *TAG = "nh-mesh";

#define BASE_URL      ${cstr(base)}
#define DEVICE_KEY    ${cstr(key)}
#define WIFI_SSID     ${cstr(network)}
#define WIFI_PASS     ${cstr(secret)}
#define NODE_NAME     ${cstr(name)}
#define GROUP_ADDR    ${group}

#define CID_ESP              0x02E5
#define VND_MODEL_ID_SERVER  0x0001
#define VND_OP_TAPE          0x01
#define VND_OP_CMD           0x02

static uint8_t net_key[16] = { ${hexList(keys.net)} };
static uint8_t app_key[16] = { ${hexList(keys.app)} };

static QueueHandle_t post_q;

// ------------------------------------------------------------- the mesh node
static esp_ble_mesh_cfg_srv_t config_server = {
    .relay = ESP_BLE_MESH_RELAY_ENABLED,
    .beacon = ESP_BLE_MESH_BEACON_ENABLED,
    .friend_state = ESP_BLE_MESH_FRIEND_NOT_SUPPORTED,
    .gatt_proxy = ESP_BLE_MESH_GATT_PROXY_ENABLED,
    .default_ttl = 7,
};

ESP_BLE_MESH_MODEL_PUB_DEF(VND_PUB, 2 + 64, ROLE_NODE);

static esp_ble_mesh_model_op_t vnd_ops[] = {
    ESP_BLE_MESH_VENDOR_MODEL_OP(VND_OP_TAPE, CID_ESP),
    ESP_BLE_MESH_VENDOR_MODEL_OP(VND_OP_CMD, CID_ESP),
    ESP_BLE_MESH_MODEL_OP_END,
};

static esp_ble_mesh_model_t root_models[] = {
    ESP_BLE_MESH_MODEL_CFG_SRV(&config_server),
};

static esp_ble_mesh_model_t vnd_models[] = {
    ESP_BLE_MESH_VENDOR_MODEL(CID_ESP, VND_MODEL_ID_SERVER, vnd_ops, &VND_PUB, NULL),
};

static esp_ble_mesh_elem_t elements[] = {
    ESP_BLE_MESH_ELEMENT(0, root_models, vnd_models),
};

static esp_ble_mesh_comp_t composition = {
    .cid = CID_ESP,
    .element_count = 1,
    .elements = elements,
};

static esp_ble_mesh_prov_t provision = {
    .uuid = {0x4e, 0x48, 0x2d, 0x43, 0x35, 0x00, 0x00, 0x00,
             0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00},
    .static_val = net_key,
    .static_val_len = 16,
};

// ---------------------------------------------------------------- the relay
static void mesh_post(const char *json) {
    esp_http_client_config_t cfg = {
        .url = BASE_URL "/functions/deviceTelemetry",
        .method = HTTP_METHOD_POST,
        .timeout_ms = 4000,
    };
    esp_http_client_handle_t client = esp_http_client_init(&cfg);
    if (!client) return;
    esp_http_client_set_header(client, "Content-Type", "application/json");
    esp_http_client_set_post_field(client, json, strlen(json));
    esp_err_t err = esp_http_client_perform(client);
    if (err != ESP_OK) {
        ESP_LOGW(TAG, "telemetry post failed: %s", esp_err_to_name(err));
    }
    esp_http_client_cleanup(client);
}

static void post_task(void *arg) {
    char *json = NULL;
    while (xQueueReceive(post_q, &json, portMAX_DELAY) == pdTRUE) {
        mesh_post(json);
        free(json);
    }
}

// Never block the mesh callback on an HTTPS round trip.
static void queue_post(const char *json) {
    char *copy = strdup(json);
    if (!copy) return;
    if (xQueueSend(post_q, &copy, 0) != pdTRUE) free(copy);
}

static void mesh_heard(uint16_t from, uint32_t op, const uint8_t *data, uint16_t len) {
    char body[96];
    uint16_t copy = len < sizeof(body) - 1 ? len : sizeof(body) - 1;
    for (uint16_t i = 0; i < copy; i++) {
        uint8_t c = data[i];
        if (c == '"' || c == '\\\\') c = '\\'';
        body[i] = (c >= 32 && c < 127) ? (char)c : '.';
    }
    body[copy] = 0;

    ESP_LOGI(TAG, "heard 0x%04x op 0x%06x: %s", (unsigned)from, (unsigned)op, body);
    printf("MESH RX %04x %s\\n", (unsigned)from, body);

    char json[384];
    snprintf(json, sizeof(json),
             "{\\"key\\":\\"%s\\",\\"kind\\":\\"mesh\\",\\"payload\\":{\\"from\\":%u,\\"op\\":%u,"
             "\\"text\\":\\"%s\\",\\"bytes\\":%u,\\"node\\":\\"%s\\"}}",
             DEVICE_KEY, (unsigned)from, (unsigned)op, body, (unsigned)len, NODE_NAME);
    queue_post(json);
}

// ------------------------------------------------------------------ callbacks
static void model_cb(esp_ble_mesh_model_cb_event_t event, esp_ble_mesh_model_cb_param_t *param) {
    switch (event) {
    case ESP_BLE_MESH_MODEL_OPERATION_EVT:
        mesh_heard(param->model_operation.ctx->addr, param->model_operation.opcode,
                   param->model_operation.msg, param->model_operation.length);
        break;
    case ESP_BLE_MESH_MODEL_SEND_COMP_EVT:
        if (param->model_send_comp.err_code) {
            ESP_LOGW(TAG, "publish failed: %d", param->model_send_comp.err_code);
        }
        break;
    default:
        break;
    }
}

static void config_cb(esp_ble_mesh_cfg_server_cb_event_t event, esp_ble_mesh_cfg_server_cb_param_t *param) {
    if (event == ESP_BLE_MESH_CFG_SERVER_STATE_CHANGE_EVT) {
        ESP_LOGI(TAG, "config op 0x%04x from 0x%04x", param->state_change.ctx->recv_op,
                 param->state_change.ctx->addr);
    }
}

static void prov_cb(esp_ble_mesh_prov_cb_event_t event, esp_ble_mesh_prov_cb_param_t *param) {
    switch (event) {
    case ESP_BLE_MESH_NODE_PROV_COMPLETE_EVT:
        ESP_LOGI(TAG, "provisioned as 0x%04x", param->node_prov_complete.unicast_addr);
        printf("MESH PROV 0x%04x\\n", param->node_prov_complete.unicast_addr);
        break;
    case ESP_BLE_MESH_NODE_PROV_LINK_OPEN_EVT:
        ESP_LOGI(TAG, "provisioning link open on bearer %d", param->node_prov_link_open.bearer);
        break;
    case ESP_BLE_MESH_NODE_PROV_LINK_CLOSE_EVT:
        ESP_LOGI(TAG, "provisioning link closed");
        break;
    default:
        break;
    }
}

// ------------------------------------------------------------------- startup
static void wifi_start(void) {
    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());
    esp_netif_create_default_wifi_sta();

    wifi_init_config_t init = WIFI_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_wifi_init(&init));

    wifi_config_t cfg = { .sta = { .threshold.authmode = WIFI_AUTH_WPA2_PSK } };
    strncpy((char *)cfg.sta.ssid, WIFI_SSID, sizeof(cfg.sta.ssid) - 1);
    strncpy((char *)cfg.sta.password, WIFI_PASS, sizeof(cfg.sta.password) - 1);

    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_STA));
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_STA, &cfg));
    ESP_ERROR_CHECK(esp_wifi_start());
    ESP_ERROR_CHECK(esp_wifi_connect());
}

static void bt_start(void) {
    esp_bt_controller_config_t cfg = BT_CONTROLLER_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_bt_controller_init(&cfg));
    ESP_ERROR_CHECK(esp_bt_controller_enable(ESP_BT_MODE_BLE));
    ESP_ERROR_CHECK(esp_bluedroid_init());
    ESP_ERROR_CHECK(esp_bluedroid_enable());
}

static void mesh_start(void) {
    ESP_ERROR_CHECK(esp_ble_mesh_register_prov_callback(prov_cb));
    ESP_ERROR_CHECK(esp_ble_mesh_register_config_server_callback(config_cb));
    ESP_ERROR_CHECK(esp_ble_mesh_register_custom_model_callback(model_cb));
    ESP_ERROR_CHECK(esp_ble_mesh_init(&provision, &composition));
    ESP_ERROR_CHECK(esp_ble_mesh_node_prov_enable(ESP_BLE_MESH_PROV_ADV | ESP_BLE_MESH_PROV_GATT));
    ESP_LOGI(TAG, "node %s up - waiting for a provisioner holding the desk keys", NODE_NAME);
}

// Desk -> mesh: one line per frame on the UART the S3 already owns.
static void uart_task(void *arg) {
    char line[128];
    size_t at = 0;
    while (1) {
        int c = fgetc(stdin);
        if (c == EOF) {
            vTaskDelay(pdMS_TO_TICKS(20));
            continue;
        }
        if (c == '\\n' || at >= sizeof(line) - 1) {
            line[at] = 0;
            at = 0;
            if (strncmp(line, "MESH SEND ", 10) == 0) {
                const char *body = line + 10;
                esp_ble_mesh_model_publish(&vnd_models[0], VND_OP_TAPE, strlen(body),
                                           (uint8_t *)body, ROLE_NODE);
                ESP_LOGI(TAG, "published %u bytes", (unsigned)strlen(body));
            }
            continue;
        }
        if (c != '\\r') line[at++] = (char)c;
    }
}

void app_main(void) {
    ESP_ERROR_CHECK(nvs_flash_init());
    post_q = xQueueCreate(6, sizeof(char *));
    xTaskCreate(post_task, "mesh-post", 4096, NULL, 4, NULL);

    wifi_start();
    bt_start();
    mesh_start();
    xTaskCreate(uart_task, "mesh-uart", 3072, NULL, 5, NULL);

    ESP_LOGI(TAG, "group ${group} - keys net %02x%02x… app %02x%02x…",
             net_key[0], net_key[1], app_key[0], app_key[1]);

    while (1) {
        vTaskDelay(pdMS_TO_TICKS(30000));
        printf("MESH ALIVE\\n");
    }
}
`;
}

export const C5_MESH_FILE = "c5_mesh.c";