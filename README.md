<div align="center">

<img src="./docs/assets/pol-community-cover.png" width="100%" alt="Cosmic illustration of Antigravity, Meta, Gemini and Cloudflare" />

# 🌌 Solina CF-Bridge

### Antigravity, offline models and a cloud bridge — together on Android

**One dashboard · Multiple AI paths · Your choice**

> **Solina CF-Bridge** is a fork of [Pol Cloudflare Bridge](https://github.com/imgutss/pol-cloudflare-bridge) by imgutss, maintained by [Solina-Projects](https://github.com/Solina-Projects). It adds a multi-AI dashboard (Gemini, Google AI Studio, Grok, ChatGPT, Claude, DeepSeek, Perplexity), ships as package `app.solina.cfbridge` signed with the Solina key, and wires upstream's Gemini keyboard fix into the app. Upstream released 1.0.4 (Custom API HTTP 502 tool-call fix, protocol hardening) on top of 1.0.3 (Pol Studio, Live Web Agent, 8-provider Custom API hub, MCP tools, 1,404 offline skills, Watchers, dual split-tunnel) — those live only in the upstream APK, whose full source is not public, so they are not in this fork. The offline chat from v1.0.1 is shipped here; the Antigravity engine is not ported.

<br/>

<a href="https://github.com/Solina-Projects/pol-cloudflare-bridge/releases/tag/v1.0.0"><img src="https://img.shields.io/badge/⬇_DOWNLOAD_APK-v1.0.0-8B5CF6?style=for-the-badge&logo=android&logoColor=white" alt="Download v1.0.0 APK" /></a>
<a href="./README_FA.md"><img src="https://img.shields.io/badge/راهنمای_فارسی-Persian_Docs-06B6D4?style=for-the-badge" alt="Persian documentation" /></a>
<a href="https://github.com/Solina-Projects/pol-cloudflare-bridge/stargazers"><img src="https://img.shields.io/badge/⭐_STAR-SUPPORT_PROJECT-F59E0B?style=for-the-badge" alt="Star this repository" /></a>

<br/><br/>

<img src="https://img.shields.io/badge/Android-8%2B-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android 8+" />
<img src="https://img.shields.io/badge/Antigravity-Mobile%20Experience-A78BFA?style=flat-square" alt="Antigravity mobile experience" />
<img src="https://img.shields.io/badge/Offline-ARM64%20%7C%20CPU-22D3EE?style=flat-square" alt="Offline ARM64 CPU" />
<img src="https://img.shields.io/badge/Bridge-Cloudflare%20Workers-F38020?style=flat-square&logo=cloudflare&logoColor=white" alt="Cloudflare Workers" />

<br/>

[🚀 Quick start](#quick-start) · [🪐 Antigravity](#antigravity) · [🌳 Architecture](#architecture) · [🧠 Offline](#offline) · [📦 Download](#download)

</div>

---

## ✨ Four experiences, one dashboard

| 🪐 Antigravity | 🌐 Gemini & Muse | 🧠 Offline | ☁️ Cloudflare bridge |
| :---: | :---: | :---: | :---: |
| On-device environment & engine | In-app service browser | Text models on CPU | Configurable connection |
| Choose a model and chat | Gemini keyboard handling | Progressive output & Markdown | No separate server required |

> **Solina CF-Bridge is an independent client, not an official Google or Cloudflare product.** Service access and capabilities depend on your account, model, permissions and service conditions.

---

<a id="antigravity"></a>

## 🪐 Antigravity — the centerpiece

Antigravity is more than a dashboard shortcut. Solina CF-Bridge opens an **on-device environment and engine** where you can sign in if needed, select an available model and continue a conversation. The app's browser and offline chat remain separate paths.

| 🎛️ Model control | 🔌 Custom API model |
| :--- | :--- |
| Sign in with Google when required | Manually enter **URL, model name and API key** |
| Choose a model next to the chat box | OpenAI-compatible custom API path |
| Persian / English interface option | Uses the configured bridge for the custom path |
| Available tools depend on the account and service | Start a new conversation after changing settings |

> **Release 1.0.4 security notice (upstream APK):** This APK (v1.0.4, versionCode 49, ~196 MB, SHA-256 `790636f392eb8e12b006bddef9a06877fd624b3308c62bd8bf0a3afe7732dae0`) contains a bridge access credential that can be extracted. Treat the bridge credential as exposed; the bridge operator can see API keys and prompts. Use only a low-risk key and avoid confidential data.
>
> Upstream 1.0.4 fixes the Custom API HTTP 502 tool-call loop (protocol translators now dispatch on part type, Auto-Heal for broken chats) — none of it is in this fork: it belongs to the Custom API hub / Antigravity engine, which was not published. The 1.0.3 features (Pol Studio, Live Web Agent, 8-provider hub, MCP, 1,404-skill vault, Watchers) are not in this fork either. Selected 1.0.4 Java patches are copied as reference in [`android/patches/v1.0.4/`](./android/patches/v1.0.4/).

**Important:** custom API integration is experimental and configured for one text model; it does not imply support for every provider or model. Tool calls, images and audio are not guaranteed across APIs. Approve file and terminal permissions only when you trust the request. Login and some native paths may use different network behavior.

<details>
<summary><b>🚀 Open Antigravity in three steps</b></summary>

1. On the dashboard, select **Antigravity** and tap Open.
2. On first launch, wait for the engine files to initialize and sign in to Google if requested.
3. Pick a model available to your account next to the message box. For a custom API, enter the URL, model name and key, then start a new conversation.

</details>

---

<a id="architecture"></a>

## 🌳 Branching architecture

Four paths begin at the same dashboard, but they do not all share the same network route:

```mermaid
flowchart TD
    App["📱 SOLINA CF-BRIDGE · Android Dashboard"]
    App --> AG["🪐 ANTIGRAVITY"]
    App --> Web["🌐 IN-APP BROWSER"]
    App --> Off["🧠 OFFLINE CHAT"]
    App --> Settings["⚙️ MANUAL SETTINGS"]

    AG --> Runtime["Local engine + interface"]
    Runtime --> Google["Google service / account"]
    Runtime --> Adapter["Custom API adapter · experimental"]
    Settings --> Adapter
    Web --> Proxy["Local CONNECT proxy"]
    Adapter --> Proxy
    Proxy --> WSS["WSS tunnel"]
    WSS --> Worker["☁️ Cloudflare Worker"]
    Worker --> Services["Supported HTTPS destinations"]

    Off --> Models["Downloaded GGUF model"]
    Models --> CPU["ARM64 CPU inference"]
    CPU --> Stream["Incremental text + Markdown"]

    classDef root fill:#18132f,stroke:#a78bfa,color:#fff,stroke-width:2px;
    classDef ag fill:#251943,stroke:#c084fc,color:#fff;
    classDef net fill:#102c38,stroke:#22d3ee,color:#fff;
    classDef off fill:#142d29,stroke:#34d399,color:#fff;
    classDef cloud fill:#402515,stroke:#fb923c,color:#fff;
    class App root;
    class AG,Runtime,Google,Adapter ag;
    class Web,Settings,Proxy,WSS,Services net;
    class Off,Models,CPU,Stream off;
    class Worker cloud;
```

<sub>This is a simplified map: not every native path or provider has been verified to use the tunnel. The Google path can vary with configuration. The custom adapter does not fall back to a direct connection when its bridge is unavailable.</sub>

### 🔀 Branch map at a glance

```text
Solina CF-Bridge
├── 🪐 Antigravity
│   ├── On-device engine and interface
│   ├── Google account and available models
│   └── Experimental custom API → local bridge → Cloudflare → service
├── 🌐 In-app browser → local bridge → Cloudflare → destination
├── 🧠 Offline chat → downloaded model → device CPU
└── ⚙️ Manual settings → URL + model name + API key
```

---

<a id="offline"></a>

## 🧠 Offline AI

After downloading a compatible model, text conversations can run without an internet connection:

| Capability | Solina experience |
| :--- | :--- |
| 📦 **Models** | Separate downloads, horizontal cards and a delete option |
| 💬 **Live response** | Incremental text instead of waiting for the entire reply |
| ⚡ **Model retention** | The loaded model stays in memory between messages |
| 📝 **Markdown** | Formatted text, lists and code |
| 🖥️ **Execution** | Text inference on the device's ARM64 CPU |

Models are not bundled in the APK. File size, memory use and speed vary by model and device. **Offline image/camera input and GPU acceleration are not included in this release.**

---

## ⌨️ Gemini & online experience

- Open Gemini and Muse in the app's internal browser.
- Updated Gemini keyboard inset handling, confirmed by a user on a device.
- Enter custom-service details manually instead of relying on automatic model discovery.
- Configure an existing Cloudflare Worker bridge from the app.

Access, account features, speed and regional restrictions depend on the service and network. **A specific outbound country or US IP is not guaranteed.**

---

<a id="quick-start"></a>

## 🚀 Quick start

**1. Install** — Download and install the [v1.0.0 APK](https://github.com/Solina-Projects/pol-cloudflare-bridge/releases/download/v1.0.0/SolinaCF-Bridge-v1.0.0.apk).

**2. Choose a path** — Open Antigravity from its card, or go to Offline AI and download a compatible model.

**3. Configure the bridge** — If you use your own Cloudflare Worker, enter its URL and bridge key in Settings. Worker files and setup are in [`worker/`](./worker/).

**4. Configure a custom API** — In Antigravity settings, manually enter your service URL, model name and API key, then start a new conversation.

<a id="download"></a>

## 📦 Download & installation

| Version | Size | Requirements | Get it |
| :---: | :---: | :---: | :---: |
| **v1.0.0** | ~**1.4 MB** | Android 8+ | [⬇️ Download APK](https://github.com/Solina-Projects/pol-cloudflare-bridge/releases/download/v1.0.0/SolinaCF-Bridge-v1.0.0.apk) |

> Upstream 1.0.4 (~196 MB) is a closed build: its app changes are not in the open-source tree, so they are not in this fork. Offline chat is shipped here instead (8.2 MB APK + a separate ~469 MB model download); the Antigravity engine is not ported.

> Back up important data before installing. Android may reject an in-place update if the installed APK uses a different signing key; uninstalling can erase app data.

<details>
<summary><b>🔍 File details and source status</b></summary>

- SHA-256: `fe0a5e45bffbaf98f63d90a0b35de2752be07262c4580dd5bea5684b11a4e2ef`
- Upstream 1.0.4 APK SHA-256 is `790636f392eb8e12b006bddef9a06877fd624b3308c62bd8bf0a3afe7732dae0` (196.3 MB, versionCode 49; upstream APK, not this fork's build). Selected 1.0.4 Java protocol patches are in [`./android/patches/v1.0.4/`](./android/patches/v1.0.4/) and 1.0.3 patches in [`./android/patches/v1.0.3/`](./android/patches/v1.0.3/) as reference only — they are not wired into this app.
- Gemini keyboard inset handling is wired into this fork (`GeminiInsets`, smali); device testing is pending, and not all devices and WebView versions have been tested.
- The repository contains earlier sources and [selected patches](./android/patches/v1.0.4/) (v1.0.3 patches in [./android/patches/v1.0.3/](./android/patches/v1.0.3/), v1.0.1 patches in [./android/patches/v1.0.1/](./android/patches/v1.0.1/)); the **complete source and an independent reproducible APK build are not currently available**.
- Bundled components and separately downloaded models may have their own license terms.

</details>

---

<div align="center">

### 🌌 One bridge. More ways to explore.

[📦 Releases](https://github.com/Solina-Projects/pol-cloudflare-bridge/releases) · [📋 Changelog](./CHANGELOG.md) · [🔒 Security](./SECURITY.md) · [🤝 Contributing](./CONTRIBUTING.md)

**Solina CF-Bridge fork by [Solina-Projects](https://github.com/Solina-Projects) — based on Pol Cloudflare Bridge by [Guts · imgutss](https://github.com/imgutss)**

</div>
