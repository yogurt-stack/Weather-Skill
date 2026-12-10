---
name: yunyao-weather
description: 使用云遥宇航（云遥、云瑶、Yunyao DataBox）查询气象数据。适用于格点预报、坐标和行政区天气时序、模式起报时间、垂直廓线和气象站数据。
---

# 云遥天气查询

根据用户要查的地点、时间、气象要素和数据来源选择命令。格点是模式产品，站点时序取决于指定的站点产品。

| 用户要查 | 命令 | 关键参数 |
| --- | --- | --- |
| 一个坐标的一项气象要素 | `grid` | `--lon --lat --element`，默认 `t2m` |
| 一个坐标的多项要素 | `grid-elements` | `--lon --lat --elements t2m,u10m,v10m` |
| 多个坐标的同组要素 | `grid-batch` | `--lons --lats --elements`，坐标按顺序配对，每次最多 5 点 |
| 指定省或市的格点时序 | `grid-region` | `--region-code --level province` 或 `city`，并传 `--elements` |
| 指定时刻的矩形格点 | `grid-bbox` | `--lon-min --lat-min --lon-max --lat-max --valid-time --element` |
| 同一位置各高度层的数据 | `grid-profile` | `--lon --lat --valid-time --element`，可选 `--levels` |
| 某个格点产品的起报批次 | `grid-base-times` | `--product-code`，免密钥 |
| 一个或多个气象站的时序 | `station` / `station-batch` | `--station-code` 或 `--station-codes`，可选 `--elements` |
| 行政区或矩形范围内各站的时序 | `station-region` | `--region-code` 或四个坐标边界，选一种 |
| 可用站点、名称与坐标 | `station-list` | 可选 `--station-code`，免密钥 |

## 执行查询

使用 Node.js 22.18+ 运行 [scripts/weather.ts](scripts/weather.ts)。从当前加载的 `SKILL.md` 找到技能目录，用脚本的绝对路径执行。对不熟悉的命令先查看 `--help`。脚本使用 Node.js 内置模块。

```bash
node "<技能目录>/scripts/weather.ts" grid-base-times --product-code yy_master
```

数据查询先读进程环境里的 `WEATHERAPI_KEY`。未设置时，从 `WEATHERAPI_ENV_FILE` 指定的文件读取，或者从命令工作目录的 `.env` 读取。已有 mini-swe-agent 根目录 `.env` 时，可在该目录运行，或将 `WEATHERAPI_ENV_FILE` 指向该文件。只把文件路径传入命令，密钥由脚本读取。

```bash
node "<技能目录>/scripts/weather.ts" grid-elements \
  --product-code yy_master --lon 116.4 --lat 39.9 \
  --elements t2m,u10m,v10m --temperature-unit Celsius \
  --start-time "$START_TIME" --end-time "$END_TIME" --time-zone CST
```

- 时序查询传 `--start-time` 和 `--end-time`。北京时间用 `--time-zone CST`，默认 `UTC`。`--base-time` 始终按 UTC 解释。`grid-bbox` 和 `grid-profile` 用单个 UTC `--valid-time`。
- 查近期预报或返回时段不完整时，先用 `grid-base-times` 核对可用批次，再按需要用 `--base-time` 固定一个覆盖目标时段的批次。
- 站点命令均需匹配的 `--data-source` 和 `--product-code`。站点编码未知时用 `station-list` 先查站点。
- 检查返回的时间、要素、单位和有效值。标明地点、产品和时区，给出本次已取得的相关气象要素。空值保留为缺测，空数组或时点不足时说明实际覆盖。多点格点查询要逐项检查 `data.items` 中的 `error`。`t2m` 是 2 米气温，站点可能返回 `K`，需要摄氏度时用 `℃ = K − 273.15`。

接口参数、原始 HTTP 请求示例及响应字段见 [references/api-docs.md](references/api-docs.md)。
