# 云遥 DataBox 天气接口参考

基础地址为 `https://databox.yunyaoyun.cn:20124/kerzarr`。接口均使用 `GET`，九个数据接口通过查询参数 `api_key` 鉴权，起报时间列表和站点列表可直接查询。2026-11-27 核对了厂商网站的开发者文档及其导出版。直达文档链接如显示“系统繁忙”，可从数据盒子首页进入开发者文档。 [数据盒子首页](https://databox.yunyaoyun.cn:20124/) · [格点数据 API](https://databox.yunyaoyun.cn:20124/docs?doc=grid-api) · [站点数据 API](https://databox.yunyaoyun.cn:20124/docs?doc=station-api)

下方示例引用当前 shell 中的 `WEATHERAPI_KEY`，对应 DataBox 控制台签发的密钥。日期和产品来自文档示例，实际调用时按产品可用时段调整。

```bash
DATABOX_URL='https://databox.yunyaoyun.cn:20124/kerzarr'
GRID_START='2026-03-13T00:00:00'
GRID_END='2026-03-13T12:00:00'
STATION_START='2025-09-14T12:00:00'
STATION_END='2025-09-14T13:00:00'
STATION_PRODUCT='table-ecmwf-0p10-240byhour'
```

## 路由速查

| 查询 | 路径 | 除鉴权外的必填参数 |
| --- | --- | --- |
| 格点单要素 | `/v2/grid/point/element` | `product_code`、`lon`、`lat`、`element`、`start_time`、`end_time` |
| 格点多要素 | `/v2/grid/point/elements` | `product_code`、`lon`、`lat`、`elements`、`start_time`、`end_time` |
| 格点多点批量 | `/v2/grid/point/elements/batch` | `product_code`、`lons`、`lats`、`elements`、`start_time`、`end_time` |
| 格点行政区时序 | `/v2/grid/region/elements` | `product_code`、`region_code`、`level`、`elements`、`start_time`、`end_time` |
| 格点矩形切片 | `/v2/grid/bbox` | `product_code`、`lon_min`、`lat_min`、`lon_max`、`lat_max`、`element`、`valid_time` |
| 格点垂直廓线 | `/v2/grid/vertical-profile` | `product_code`、`lon`、`lat`、`element`、`valid_time` |
| 格点起报时间 | `/v2/grid/base-times` | `product_code` |
| 单站点时序 | `/v2/station/data` | `data_source`、`product_code`、`station_code`、`start_time`、`end_time` |
| 多站点时序 | `/v2/station/data/batch` | `data_source`、`product_code`、`station_codes`、`start_time`、`end_time` |
| 区域站点时序 | `/v2/station/data/region` | `data_source`、`product_code`、`start_time`、`end_time`，另提供 `region_code` 或完整矩形边界 |
| 站点列表 | `/v2/station/list` | `data_source`、`product_code` |

## 公共时间与坐标

- 时序路由使用 `start_time` 和 `end_time`，格式为 `YYYY-MM-DDTHH:mm:ss`，省略 `Z` 和数值时区偏移。`time_zone` 接受 `UTC` 或 `CST`（北京时间，UTC+8），同时决定输入时刻和响应中的 `times`。
- 格点时序参数表的默认时区为 `UTC`。站点参数表也写 `UTC`，站点注意事项则写北京时间。本参考的时序示例都显式传 `time_zone=UTC`。
- 数据路由的可选 `base_time` 表示预报起报时刻，始终按 UTC 解释。格点矩形切片和垂直廓线使用单个 `valid_time`，文档示例按 UTC 传 ISO 8601 时刻。
- 格点单点的 `lon` 接受 `-180` 到 `180` 或 `0` 到 `360`，服务端转换到产品的经度轴。`lat` 范围为 `-90` 到 `90`。

## 格点查询的可选参数

- 四个格点时序路由支持 `base_time`、`time_zone`、`time_resolution`。分辨率可取 `raw`、`15m`、`30m`、`1h`、`3h`、`6h` 或 `1d`，默认 `raw`。
- 矩形切片和垂直廓线支持 `base_time`。批量多点另有通用目标单位 `unit`。
- 单要素用 `element`，多要素用逗号分隔的 `elements`。同一请求的多个要素应属于同一层次类型。近地面示例为 `t2m,u10m,v10m`，等压面示例为 `t500hpa,t850hpa`，高度层要素示例为 `u100m`。

格点数据路由可按要素类型请求目标单位。站点时序根据产品配置返回单位，读取响应中的 `unit`。

| 单位参数 | 取值与默认值 |
| --- | --- |
| `temperature_unit` | 参数表列出 `C`、`F`、`K`。厂商请求示例用 `Celsius`，网页单位选项使用 `Celsius`、`Fahrenheit`、`Kelvin` |
| `wind_speed_unit` | `m/s` 或 `km/h` |
| `precipitation_unit` | `kg/m²/s`、`mm/h` 或 `mm/s`。省略时沿用产品单位 |
| `pressure_unit` | `Pa` 或 `hPa` |
| `specific_humidity_unit` | `kg/kg` 或 `g/kg`。相对湿度保留 `%` |
| `radiation_unit` | `W/m²` 或 `J/m²`，默认 `W/m²`。网页只在行政区时序参数表列出，导出版将其列入全部六个格点数据路由 |

## 格点接口示例

### 单要素点

查询北京近地面 2 米温度。厂商单要素小节提供请求示例，响应外层见下方通用说明，实际时刻和单位以返回字段为准。

```bash
curl -G "$DATABOX_URL/v2/grid/point/element" \
  --data-urlencode "api_key=$WEATHERAPI_KEY" --data-urlencode 'product_code=yy_master' \
  --data-urlencode 'lon=116.4' --data-urlencode 'lat=39.9' --data-urlencode 'element=t2m' \
  --data-urlencode "start_time=$GRID_START" --data-urlencode "end_time=$GRID_END" \
  --data-urlencode 'time_zone=UTC' --data-urlencode 'temperature_unit=Celsius'
```

### 多要素点

查询北京的温度与 10 米风分量。

```bash
curl -G "$DATABOX_URL/v2/grid/point/elements" \
  --data-urlencode "api_key=$WEATHERAPI_KEY" --data-urlencode 'product_code=yy_master' \
  --data-urlencode 'lon=116.4' --data-urlencode 'lat=39.9' --data-urlencode 'elements=t2m,u10m,v10m' \
  --data-urlencode "start_time=$GRID_START" --data-urlencode "end_time=$GRID_END" \
  --data-urlencode 'time_zone=UTC' --data-urlencode 'time_resolution=1h'
```

### 多点批量

`lons` 和 `lats` 均为逗号分隔列表，按索引一一对应，长度必须相等且每次允许 1 到 5 点。需要更多点时分组请求。

```bash
curl -G "$DATABOX_URL/v2/grid/point/elements/batch" \
  --data-urlencode "api_key=$WEATHERAPI_KEY" --data-urlencode 'product_code=yy_master' \
  --data-urlencode 'lons=116.4,121.5' --data-urlencode 'lats=39.9,31.2' --data-urlencode 'elements=t2m,ws10' \
  --data-urlencode "start_time=$GRID_START" --data-urlencode "end_time=$GRID_END" \
  --data-urlencode 'time_zone=UTC' --data-urlencode 'time_resolution=1h'
```

结果在 `data.items`，每项包含输入索引和坐标。成功点的 `elements` 按要素编码保存 `times`、`values` 与 `unit`。部分点查询失败时外层 `success` 仍可为 `true`，失败项带 `error`，汇总见 `stats.success_count` 和 `stats.errors`。列表长度不等或超过 5 点时整批失败，响应可能只有 `success` 和 `message`。

### 行政区格点时序

`region_code` 使用行政区编码，`level` 取 `province` 或 `city`。例如四川省为 `510000`，成都市为 `510100`。厂商注明 `radarai`、`rainfall` 等分钟级产品不支持市级查询。

```bash
curl -G "$DATABOX_URL/v2/grid/region/elements" \
  --data-urlencode "api_key=$WEATHERAPI_KEY" --data-urlencode 'product_code=yy_master' \
  --data-urlencode 'region_code=510000' --data-urlencode 'level=province' --data-urlencode 'elements=t2m,u10m' \
  --data-urlencode "start_time=$GRID_START" --data-urlencode "end_time=$GRID_END" --data-urlencode 'time_zone=UTC'
```

成功示例在 `data` 返回行政区名称及代表点坐标，`data.elements[要素编码]` 包含 `unit`、`times` 与 `values`。

### 矩形格点切片

同时提供经纬度的四个边界值。接口返回指定要素在 `valid_time` 的二维网格。

```bash
curl -G "$DATABOX_URL/v2/grid/bbox" \
  --data-urlencode "api_key=$WEATHERAPI_KEY" --data-urlencode 'product_code=yy_master' \
  --data-urlencode 'lon_min=103.27' --data-urlencode 'lat_min=29.74' \
  --data-urlencode 'lon_max=104.87' --data-urlencode 'lat_max=31.34' \
  --data-urlencode 'element=t2m' --data-urlencode 'valid_time=2026-06-12T00:00:00' \
  --data-urlencode 'base_time=2026-06-11T18:00:00'
```

### 垂直廓线

`element` 必须含垂直层次维度，例如 `t850hpa`。可用 `levels` 按逗号分隔筛选层次。

```bash
curl -G "$DATABOX_URL/v2/grid/vertical-profile" \
  --data-urlencode "api_key=$WEATHERAPI_KEY" --data-urlencode 'product_code=yy_master' \
  --data-urlencode 'lon=104.0' --data-urlencode 'lat=30.5' --data-urlencode 'element=t850hpa' \
  --data-urlencode 'valid_time=2026-06-12T00:00:00' --data-urlencode 'base_time=2026-06-11T18:00:00' \
  --data-urlencode 'levels=850,500,200'
```

### 起报时间列表

查询产品当前可用的起报时间，无需 `api_key`。

```bash
curl -G "$DATABOX_URL/v2/grid/base-times" --data-urlencode 'product_code=yy_master'
```

2026-11-27 对 `yy_master` 的实际响应中，`data.items` 按分区给出了 `partition_key`、`base_time` 和带 `Z` 后缀的 `base_time_utc`。选择预报批次可直接取这里的 `base_time`。

## 站点接口

所有站点接口均要求 `product_code` 与 `data_source` 匹配。下列时序路由支持共同的可选参数。

官网示例使用 `dw40` 和 `table-ecmwf-0p10-240byhour`。2026-11-27 用这组值调用公开站点列表时，服务返回 `Station product not found`。实际查询请填写当前可用的站点产品及其数据源。

| 参数 | 含义 |
| --- | --- |
| `elements` | 逗号分隔的站点要素筛选，省略时查询产品全部可用要素 |
| `base_time` | 预报指定起报时刻，始终为 UTC |
| `forecast_day_offset` | 按有效日选择 `D-N` 的起报，`N` 为 `1` 到 `10`，默认 `2`。与 `base_time` 互斥 |
| `include_extended_points` | `0` 仅中心点，`1` 包含扩展点。默认 `0` |
| `time_zone` | 见公共时间与坐标 |

厂商注意事项给出单次时序最长 7 天，区域查询最多返回 500 站，观测数据通常延迟 5 到 30 分钟。

### 单站点时序

`station_code` 为站点列表返回的编码。成功示例的 `data` 包含产品编码、站点编码、名称、坐标、`times`、`elements` 与 `count`。按索引配对 `times` 和 `elements[要素编码].values`，数值单位由该要素的 `unit` 给出。示例中 `t2m` 为 `K`。

```bash
curl -G "$DATABOX_URL/v2/station/data" \
  --data-urlencode "api_key=$WEATHERAPI_KEY" \
  --data-urlencode 'data_source=dw40' --data-urlencode "product_code=$STATION_PRODUCT" \
  --data-urlencode 'station_code=SanXiaPiShan' --data-urlencode 'elements=t2m' \
  --data-urlencode "start_time=$STATION_START" --data-urlencode "end_time=$STATION_END" \
  --data-urlencode 'time_zone=UTC' --data-urlencode 'base_time=2025-09-13T12:00:00'
```

### 多站点时序

`station_codes` 为逗号分隔的站点列表。厂商的端点参数表写最多 500 站，通用注意事项写最多 50 站，按每批最多 50 站可兼容两处说明。

```bash
curl -G "$DATABOX_URL/v2/station/data/batch" \
  --data-urlencode "api_key=$WEATHERAPI_KEY" \
  --data-urlencode 'data_source=dw40' --data-urlencode "product_code=$STATION_PRODUCT" \
  --data-urlencode 'station_codes=BoRunJiangHai,ChangJiangXiangHai' --data-urlencode 'elements=t2m' \
  --data-urlencode 'start_time=2025-09-05T03:00:00' --data-urlencode 'end_time=2025-09-05T06:00:00' \
  --data-urlencode 'time_zone=UTC'
```

`data.stations` 中的每站数据沿用单站的时序结构。文档示例还返回 `requested_count`、`returned_count`、`non_empty_count` 与 `total_time_points`。

### 区域站点时序

区域筛选二选一。可传 `region_code`，也可同时传 `lon_min`、`lat_min`、`lon_max`、`lat_max`。

```bash
curl -G "$DATABOX_URL/v2/station/data/region" \
  --data-urlencode "api_key=$WEATHERAPI_KEY" \
  --data-urlencode 'data_source=dw40' --data-urlencode "product_code=$STATION_PRODUCT" \
  --data-urlencode 'region_code=110000' --data-urlencode 'elements=pt' \
  --data-urlencode 'start_time=2026-03-20T00:00:00' --data-urlencode 'end_time=2026-03-20T23:00:00' \
  --data-urlencode 'time_zone=UTC'
```

查询北京市的矩形范围可将上面的 `region_code=110000` 换为 `lon_min=116`、`lat_min=39`、`lon_max=117`、`lat_max=40` 四个编码参数。响应结构与多站点类似，示例中无数据的站点仍可能出现在 `data.stations`，可参考 `non_empty_count`。

### 站点列表

接口按 `station_code` 去重并返回站点元数据，无需 `api_key`。可选 `station_code` 用于筛选单站。

```bash
curl -G "$DATABOX_URL/v2/station/list" \
  --data-urlencode 'data_source=dw40' --data-urlencode "product_code=$STATION_PRODUCT" \
  --data-urlencode 'station_code=BoRunJiangHai'
```

成功示例在 `data` 返回 `table_name`、`stations` 与 `count`。站点元数据包括编码、名称、坐标及区域字段，部分名称可能为空。

## 响应与错误

厂商文档的公共 JSON 外层为 `success`、`message`、`data` 和 `stats`。`stats.elapsed_time` 是处理耗时（毫秒），格点示例另有 `stats.cache_hit`。同时检查 HTTP 状态和 JSON 的 `success`，业务失败时 `message` 给出原因，`data` 可能为空。对批量格点查询还需检查逐点 `error`。 [格点数据 API](https://databox.yunyaoyun.cn:20124/docs?doc=grid-api) · [站点数据 API](https://databox.yunyaoyun.cn:20124/docs?doc=station-api)

| HTTP 状态 | 含义 |
| --- | --- |
| `401` | 缺少 API Key |
| `403` | API Key 无效、停用或无权访问所选产品 |
| `429` | 当日调用额度耗尽，额度于北京时间零点重置 |
