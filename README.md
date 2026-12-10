# 云遥天气 Skill

在 Codex 中查询云遥宇航 DataBox 的格点预报、气象站时序和预报起报时间。提供地点、时段和气象要素后，Codex 可以调用本仓库的查询脚本，将返回的数据整理成便于阅读的结果。

## 支持的查询

| 查询对象 | 可以查什么 | 子命令 |
| --- | --- | --- |
| 格点时序 | 按经纬度查询单点单要素、单点多要素或多点数据 | `grid`、`grid-elements`、`grid-batch` |
| 区域和垂直层 | 省市代表点时序、指定时刻的矩形格点和垂直廓线 | `grid-region`、`grid-bbox`、`grid-profile` |
| 气象站 | 单站、多站或指定区域内各站的时序 | `station`、`station-batch`、`station-region` |
| 产品信息 | 可用的预报起报时间和站点列表 | `grid-base-times`、`station-list` |

可查的要素、时段和空间范围取决于所选产品。`--base-time` 用于指定预报批次，始终按 UTC 传入。时序查询的输入和输出时间由 `--time-zone` 指定，可选 UTC 或北京时间（`CST`）。

## 安装到 Codex

运行脚本需要 Node.js 22.18 或更新版本。使用支持 `gh skill` 的 GitHub CLI 将技能安装到 Codex 的用户级技能目录。 [GitHub CLI 安装文档](https://cli.github.com/manual/gh_skill_install)

```bash
gh skill install yogurt-stack/Weather-Skill yunyao-weather \
  --dir "$HOME/.agents/skills"
```

安装后打开 Codex，选择 `yunyao-weather`。在 Codex CLI 中可用 `$` 打开技能选择器。如果未显示该技能，重启 Codex 后再试。 [Codex Skill 文档](https://developers.openai.com/codex/skills)

## 先试一次免密钥查询

在 Codex 中发送下面的提示。

```text
$yunyao-weather 查询 yy_master 产品最近一次可用的起报时间，给出 UTC 和北京时间。
```

也可以在终端直接运行脚本。

```bash
node "$HOME/.agents/skills/yunyao-weather/scripts/weather.ts" grid-base-times --product-code yy_master
```

起报时间列表和站点列表可以直接查询。查询气温、风速等数值时，使用自己的 DataBox API 密钥。

## 配置密钥并查询气象数值

在 DataBox 申请 API 密钥。在 Codex 当前项目的工作目录创建本机 `.env` 文件，将下方占位值换成你自己的密钥。 [DataBox 官网](https://databox.yunyaoyun.cn:20124/)

```dotenv
WEATHERAPI_KEY=your_databox_api_key
```

脚本优先读取进程环境里的 `WEATHERAPI_KEY`。也可以用 `WEATHERAPI_ENV_FILE` 指向其他位置的配置文件。请把密钥和 `.env` 留在本机。

```text
$yunyao-weather 用 yy_master 查询成都（104.0663°E，30.5730°N）未来 24 小时的 2 米气温。先核对可用的起报批次，以北京时间和摄氏度返回结果，并标明缺测时段。
```

## Skill 的结构与调用方式

### `SKILL.md` 和元数据

Skill 把 Agent 的操作指令和配套资源放在一个目录中。`SKILL.md` 的开头是 YAML 元数据，后面是 Markdown 格式的操作指令。

```yaml
---
name: yunyao-weather
description: 使用云遥宇航（云遥、云瑶、Yunyao DataBox）查询气象数据。适用于格点预报、坐标和行政区天气时序、模式起报时间、垂直廓线和气象站数据。
---
```

`name` 和 `description` 是必填字段。`name` 与技能目录名一致，`description` 写清能做什么、何时使用。规范也支持 `license`、`compatibility` 和 `metadata` 等可选字段，用于记录许可证、运行环境要求和附加信息。 [Agent Skills 规范](https://agentskills.io/specification)

### Codex 如何按需加载

1. **发现技能。** Codex 先读取技能名称和描述。用户可以显式选择 `$yunyao-weather`，Codex 也可以根据描述匹配气象查询任务。
2. **读取指令。** 选用技能后，Codex 读取 `SKILL.md`，根据地点、时段和要素选择查询命令。需要核对接口参数时，再查 `references/api-docs.md`。
3. **运行脚本。** Codex 在终端运行 `scripts/weather.ts`。脚本解析参数，按需读取密钥，调用 DataBox API，并将 JSON 写到标准输出。Codex 根据返回的时间、单位和数值整理答案。

这种依次读取元数据、操作指令和资源的方式称为渐进式披露。 [Codex Skill 文档](https://developers.openai.com/codex/skills)

### 仓库目录

```text
Weather-Skill/
├── README.md
├── LICENSE
└── yunyao-weather/
    ├── SKILL.md                     # 查询指令和技能元数据
    ├── agents/
    │   └── openai.yaml              # Codex 中的显示名称和示例提示
    ├── references/
    │   └── api-docs.md              # 接口参数、请求示例和响应字段
    └── scripts/
        ├── weather.ts               # CLI 入口和子命令分发
        ├── package.json             # 声明脚本使用 ES 模块
        └── lib/
            ├── weather-common.ts    # 时间校验、HTTP 请求与响应处理
            ├── weather-grid.ts      # 格点查询和起报时间列表
            └── weather-station.ts   # 站点列表和站点时序查询
```

终端入口支持 `--help` 查看子命令，在子命令后追加 `--help` 可查看参数。 [Skill 指令](https://github.com/yogurt-stack/Weather-Skill/blob/main/yunyao-weather/SKILL.md) · [查询脚本](https://github.com/yogurt-stack/Weather-Skill/blob/main/yunyao-weather/scripts/weather.ts) · [API 参考](https://github.com/yogurt-stack/Weather-Skill/blob/main/yunyao-weather/references/api-docs.md)

## 许可证

本仓库的 Skill 指令、脚本和说明文档采用 MIT 许可证。DataBox API 的访问和返回数据的使用遵循服务提供方的条款及相应数据授权。 [MIT 许可证](LICENSE)
