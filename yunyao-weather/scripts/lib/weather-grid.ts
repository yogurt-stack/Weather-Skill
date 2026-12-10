import { createDataboxRequest, timeParams, wallClock } from "./weather-common.ts";
import type { WeatherTimeRange } from "./weather-common.ts";

export type GridUnitOptions = {
  temperatureUnit?: string;
  windSpeedUnit?: string;
  precipitationUnit?: string;
  pressureUnit?: string;
  specificHumidityUnit?: string;
  radiationUnit?: string;
};

type GridOptions = GridUnitOptions & { productCode?: string };
type GridSeriesOptions = GridOptions & WeatherTimeRange & { timeResolution?: string };
type GridInstantOptions = GridOptions & { validTime: string; baseTime?: string };
type Point = { lon: number; lat: number };

export type WeatherQuery = Point & GridSeriesOptions & { element?: string };
export type GetWeather = (query: WeatherQuery) => Promise<unknown>;
export type GridPointElementsQuery = Point & GridSeriesOptions & { elements: string };
export type GridBatchQuery = GridSeriesOptions & {
  lons: string | readonly number[];
  lats: string | readonly number[];
  elements: string;
  unit?: string;
};
export type GridRegionQuery = GridSeriesOptions & { regionCode: string; level: string; elements: string };
export type GridBboxQuery = GridInstantOptions & {
  lonMin: number;
  latMin: number;
  lonMax: number;
  latMax: number;
  element: string;
};
export type GridVerticalProfileQuery = Point & GridInstantOptions & { element: string; levels?: string };

const unitFields = {
  temperatureUnit: ["temperature_unit", ["Celsius", "Fahrenheit", "Kelvin", "C", "F", "K"]],
  windSpeedUnit: ["wind_speed_unit", ["m/s", "km/h"]],
  precipitationUnit: ["precipitation_unit", ["kg/m²/s", "mm/h", "mm/s"]],
  pressureUnit: ["pressure_unit", ["Pa", "hPa"]],
  specificHumidityUnit: ["specific_humidity_unit", ["kg/kg", "g/kg"]],
  radiationUnit: ["radiation_unit", ["W/m²", "J/m²"]],
} satisfies Record<keyof GridUnitOptions, [string, string[]]>;

function required(value: string, label: string): string {
  const text = value.trim();
  if (!text) throw new Error(`${label}不能为空`);
  return text;
}

function csv(value: string, label: string): string[] {
  const entries = value.split(",").map((entry) => entry.trim());
  if (entries.some((entry) => !entry)) throw new Error(`${label}使用逗号分隔，每项不能为空`);
  return entries;
}

function elementsParam(value: string): string {
  const codes = csv(value, "气象要素");
  const isPressureLevel = (code: string) => /\d+hpa$/i.test(code);
  if (codes.some(isPressureLevel) && !codes.every(isPressureLevel)) {
    throw new Error("多要素查询须使用同一层次类型");
  }
  return codes.join(",");
}

function coordinates(value: string | readonly number[], label: string): readonly number[] {
  return typeof value === "string" ? csv(value, label).map(Number) : value;
}

function longitude(value: number): string {
  if (!Number.isFinite(value) || value < -180 || value > 360) throw new Error("经度必须在 -180 到 360 之间");
  return String(value);
}

function latitude(value: number): string {
  if (!Number.isFinite(value) || value < -90 || value > 90) throw new Error("纬度必须在 -90 到 90 之间");
  return String(value);
}

function setPoint(params: URLSearchParams, query: Point) {
  params.set("lon", longitude(query.lon));
  params.set("lat", latitude(query.lat));
}

function setGridOptions(params: URLSearchParams, options: GridOptions) {
  params.set("product_code", required(options.productCode ?? "yy_master", "产品代码"));
  for (const field of Object.keys(unitFields) as (keyof GridUnitOptions)[]) {
    const value = options[field];
    if (value === undefined) continue;
    const [parameter, accepted] = unitFields[field];
    if (!accepted.includes(value)) throw new Error(`${parameter} 必须为 ${accepted.join("、")}`);
    params.set(parameter, value);
  }
}

function seriesParams(query: GridSeriesOptions): URLSearchParams {
  const params = timeParams(query);
  setGridOptions(params, query);
  if (query.timeResolution !== undefined) {
    if (!["raw", "15m", "30m", "1h", "3h", "6h", "1d"].includes(query.timeResolution)) {
      throw new Error("时间分辨率必须为 raw、15m、30m、1h、3h、6h 或 1d");
    }
    params.set("time_resolution", query.timeResolution);
  }
  return params;
}

function instantParams(query: GridInstantOptions): URLSearchParams {
  wallClock(query.validTime, "有效时间", true);
  const params = new URLSearchParams({ valid_time: query.validTime });
  if (query.baseTime !== undefined) {
    wallClock(query.baseTime, "起报时间", true);
    params.set("base_time", query.baseTime);
  }
  setGridOptions(params, query);
  return params;
}

export function createGridWeatherApi(apiKey?: string) {
  const privateRequest = apiKey === undefined ? undefined : createDataboxRequest(apiKey);
  const publicRequest = createDataboxRequest();
  function request(path: string, params: URLSearchParams): Promise<unknown> {
    if (!privateRequest) throw new Error("缺少云遥天气 API key");
    return privateRequest(path, params);
  }

  return {
    async point(query: WeatherQuery): Promise<unknown> {
      const params = seriesParams(query);
      setPoint(params, query);
      params.set("element", required(query.element ?? "t2m", "气象要素"));
      return request("grid/point/element", params);
    },
    async pointElements(query: GridPointElementsQuery): Promise<unknown> {
      const params = seriesParams(query);
      setPoint(params, query);
      params.set("elements", elementsParam(query.elements));
      return request("grid/point/elements", params);
    },
    async batch(query: GridBatchQuery): Promise<unknown> {
      const lons = coordinates(query.lons, "经度");
      const lats = coordinates(query.lats, "纬度");
      if (!lons.length || lons.length !== lats.length) throw new Error("经纬度列表必须等长且至少有一个点");
      if (lons.length > 5) throw new Error("每次批量查询最多 5 个点，请分次查询");
      const params = seriesParams(query);
      params.set("lons", lons.map(longitude).join(","));
      params.set("lats", lats.map(latitude).join(","));
      params.set("elements", elementsParam(query.elements));
      if (query.unit !== undefined) params.set("unit", required(query.unit, "通用目标单位"));
      return request("grid/point/elements/batch", params);
    },
    async region(query: GridRegionQuery): Promise<unknown> {
      if (!/^\d{6}$/.test(query.regionCode)) throw new Error("行政区代码必须为 6 位数字");
      if (query.level !== "province" && query.level !== "city") throw new Error("行政层级必须为 province 或 city");
      const params = seriesParams(query);
      if (query.level === "city" && ["radarai", "rainfall"].includes(params.get("product_code") ?? "")) {
        throw new Error("该分钟级产品暂不支持市级查询");
      }
      params.set("region_code", query.regionCode);
      params.set("level", query.level);
      params.set("elements", elementsParam(query.elements));
      return request("grid/region/elements", params);
    },
    async bbox(query: GridBboxQuery): Promise<unknown> {
      if (query.lonMin > query.lonMax || query.latMin > query.latMax) {
        throw new Error("矩形区域的最小经纬度不能大于最大经纬度");
      }
      const params = instantParams(query);
      params.set("lon_min", longitude(query.lonMin));
      params.set("lat_min", latitude(query.latMin));
      params.set("lon_max", longitude(query.lonMax));
      params.set("lat_max", latitude(query.latMax));
      params.set("element", required(query.element, "气象要素"));
      return request("grid/bbox", params);
    },
    async verticalProfile(query: GridVerticalProfileQuery): Promise<unknown> {
      const params = instantParams(query);
      setPoint(params, query);
      params.set("element", required(query.element, "气象要素"));
      if (query.levels !== undefined) params.set("levels", csv(query.levels, "廓线层次").join(","));
      return request("grid/vertical-profile", params);
    },
    async baseTimes({ productCode }: { productCode: string }): Promise<unknown> {
      const params = new URLSearchParams({ product_code: required(productCode, "产品代码") });
      return publicRequest("grid/base-times", params);
    },
  };
}

export function createWeatherApi(apiKey: string): GetWeather {
  if (!apiKey.trim()) throw new Error("缺少云遥天气 API key");
  return createGridWeatherApi(apiKey).point;
}
