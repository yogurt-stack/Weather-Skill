const databoxUrl = "https://databox.yunyaoyun.cn:20124/kerzarr/v2/";
const wallClockPattern = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/;
const millisecondsPerDay = 86_400_000;

export type WeatherTimeRange = {
  startTime: string;
  endTime: string;
  timeZone?: string;
  baseTime?: string;
};

export function wallClock(value: string, label: string, allowUtcSuffix = false): number {
  const time = allowUtcSuffix ? value.replace(/Z$/, "") : value;
  if (!wallClockPattern.test(time)) throw new Error(`${label}必须为 ISO 8601 时间，例如 2026-03-13T00:00:00`);
  // UTC here is a neutral comparison basis for two values in the same query time zone.
  const millis = Date.parse(`${time}Z`);
  if (!Number.isFinite(millis) || new Date(millis).toISOString().slice(0, 10) !== time.slice(0, 10)) {
    throw new Error(`${label}日期无效`);
  }
  return millis;
}

export function timeParams({ startTime, endTime, timeZone, baseTime }: WeatherTimeRange, maxDays?: number) {
  const start = wallClock(startTime, "开始时间");
  const end = wallClock(endTime, "结束时间");
  if (end < start) throw new Error("结束时间必须等于或晚于开始时间");
  if (maxDays !== undefined && end - start > maxDays * millisecondsPerDay) {
    throw new Error(`单次查询时间范围最多 ${maxDays} 天`);
  }
  const params = new URLSearchParams({ start_time: startTime, end_time: endTime });
  if (timeZone !== undefined) {
    if (timeZone !== "UTC" && timeZone !== "CST") throw new Error("查询时区必须为 UTC 或 CST");
    params.set("time_zone", timeZone);
  }
  if (baseTime !== undefined) {
    wallClock(baseTime, "起报时间", true);
    params.set("base_time", baseTime);
  }
  return params;
}

export function createDataboxRequest(apiKey?: string) {
  const key = apiKey?.trim();
  if (apiKey !== undefined && !key) throw new Error("缺少云遥天气 API key");

  const secrets = key ? new Set([key, encodeURIComponent(key), new URLSearchParams({ key }).toString().slice(4)]) : [];
  const safeMessage = (value: unknown) => {
    if (typeof value !== "string") return "";
    let redacted = value;
    for (const secret of secrets) redacted = redacted.replaceAll(secret, "[redacted]");
    return redacted.replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, 400);
  };

  return async (path: string, params: URLSearchParams): Promise<unknown> => {
    const url = new URL(path, databoxUrl);
    if (key) params.set("api_key", key);
    url.search = params.toString();
    const signal = AbortSignal.timeout(8_000);

    let response: Response;
    try {
      response = await fetch(url, { signal, redirect: "error" });
    } catch {
      throw new Error(signal.aborted ? "天气查询超时" : "天气查询请求失败");
    }
    if (!response.ok) {
      // HTTP status stays useful even when a proxy replaces the body with HTML.
      throw new Error(`天气查询失败（HTTP ${response.status}）`);
    }
    let result: unknown;
    try {
      result = await response.json();
    } catch (error) {
      if (signal.aborted) throw new Error("天气查询超时");
      if (error instanceof SyntaxError) throw new Error("天气服务返回的内容不是有效的 JSON");
      throw new Error("无法读取天气服务响应");
    }
    if (result && typeof result === "object" && "success" in result && result.success === false) {
      const detail = safeMessage("message" in result ? result.message : undefined);
      throw new Error(detail ? `天气查询失败。${detail}` : "天气查询失败");
    }
    return result;
  };
}
