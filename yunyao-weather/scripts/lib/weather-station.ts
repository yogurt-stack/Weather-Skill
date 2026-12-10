import { createDataboxRequest, timeParams, type WeatherTimeRange } from "./weather-common.ts";

type StationProduct = {
  dataSource: string;
  productCode: string;
};

type StationDataQuery = WeatherTimeRange & StationProduct & {
  elements?: string;
  forecastDayOffset?: number;
  includeExtendedPoints?: number;
};

export type StationWeatherQuery = StationDataQuery & {
  stationCode: string;
};

export type StationBatchWeatherQuery = StationDataQuery & {
  stationCodes: string | readonly string[];
};

type StationRegion = {
  regionCode: string;
  lonMin?: never;
  latMin?: never;
  lonMax?: never;
  latMax?: never;
} | {
  regionCode?: never;
  lonMin: number;
  latMin: number;
  lonMax: number;
  latMax: number;
};

export type StationRegionWeatherQuery = StationDataQuery & StationRegion;

export type StationListQuery = StationProduct & {
  stationCode?: string;
};

function requiredText(value: string, label: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label}不能为空`);
  return value;
}

function setStationProduct(params: URLSearchParams, { dataSource, productCode }: StationProduct) {
  params.set("data_source", requiredText(dataSource, "数据源"));
  params.set("product_code", requiredText(productCode, "产品代码"));
}

function commaSeparated(value: string | readonly string[], label: string, max?: number): string {
  const codes = (typeof value === "string" ? value.split(",") : value).map((code) => code.trim());
  if (!codes.length || codes.some((code) => !code || code.includes(","))) {
    throw new Error(`${label}必须以逗号分隔，每项不能为空`);
  }
  if (max !== undefined && codes.length > max) throw new Error(`单次批量查询最多支持 ${max} 个站点`);
  return codes.join(",");
}

function stationDataParams(query: StationDataQuery): URLSearchParams {
  const { elements, baseTime, forecastDayOffset, includeExtendedPoints } = query;
  const params = timeParams(query, 7);
  setStationProduct(params, query);
  if (elements !== undefined) params.set("elements", commaSeparated(elements, "要素代码"));
  if (forecastDayOffset !== undefined) {
    if (baseTime !== undefined) throw new Error("起报时间和起报日偏移只能指定其一");
    if (!Number.isInteger(forecastDayOffset) || forecastDayOffset < 1 || forecastDayOffset > 10) {
      throw new Error("起报日偏移必须为 1 到 10 的整数");
    }
    params.set("forecast_day_offset", String(forecastDayOffset));
  }
  if (includeExtendedPoints !== undefined) {
    if (includeExtendedPoints !== 0 && includeExtendedPoints !== 1) throw new Error("扩展点开关必须为 0 或 1");
    params.set("include_extended_points", String(includeExtendedPoints));
  }
  return params;
}

export function createStationWeatherApi(apiKey: string): (query: StationWeatherQuery) => Promise<unknown> {
  const request = createDataboxRequest(apiKey);
  return async (query) => {
    const params = stationDataParams(query);
    params.set("station_code", requiredText(query.stationCode, "站点编码"));
    return request("station/data", params);
  };
}

export function createStationBatchWeatherApi(apiKey: string): (query: StationBatchWeatherQuery) => Promise<unknown> {
  const request = createDataboxRequest(apiKey);
  return async (query) => {
    const params = stationDataParams(query);
    params.set("station_codes", commaSeparated(query.stationCodes, "站点编码", 500));
    return request("station/data/batch", params);
  };
}

export function createStationRegionWeatherApi(apiKey: string): (query: StationRegionWeatherQuery) => Promise<unknown> {
  const request = createDataboxRequest(apiKey);
  return async (query) => {
    const params = stationDataParams(query);
    const { regionCode, lonMin, latMin, lonMax, latMax } = query;
    const bounds = { lon_min: lonMin, lat_min: latMin, lon_max: lonMax, lat_max: latMax };
    if (regionCode !== undefined) {
      if (Object.values(bounds).some((value) => value !== undefined)) {
        throw new Error("行政区代码和经纬度范围只能指定其一");
      }
      params.set("region_code", requiredText(regionCode, "行政区代码"));
    } else {
      for (const [name, value] of Object.entries(bounds)) {
        if (!Number.isFinite(value)) throw new Error("经纬度范围必须提供四个有效数值");
        params.set(name, String(value));
      }
      if (latMin < -90 || latMax > 90 || latMin > latMax || lonMin > lonMax) {
        throw new Error("最小经纬度不能大于最大值，纬度必须在 -90 到 90 之间");
      }
    }
    return request("station/data/region", params);
  };
}

export async function listStations(query: StationListQuery): Promise<unknown> {
  const params = new URLSearchParams();
  setStationProduct(params, query);
  if (query.stationCode !== undefined) params.set("station_code", requiredText(query.stationCode, "站点编码"));
  return createDataboxRequest()("station/list", params);
}
