import { readFileSync } from "node:fs";
import { parseArgs, parseEnv } from "node:util";
import { createGridWeatherApi } from "./lib/weather-grid.ts";
import {
  createStationWeatherApi, createStationBatchWeatherApi,
  createStationRegionWeatherApi, listStations,
} from "./lib/weather-station.ts";

const range = ["start-time", "end-time"];
const coordinate = ["lon", "lat"];
const bounds = ["lon-min", "lat-min", "lon-max", "lat-max"];
const gridUnits = ["temperature-unit", "wind-speed-unit", "precipitation-unit", "pressure-unit", "specific-humidity-unit", "radiation-unit"];
const gridInstant = ["product-code", "base-time", ...gridUnits];
const gridSeries = [...gridInstant, "time-zone", "time-resolution"];
const stationProduct = ["data-source", "product-code"];
const stationSeries = ["elements", "time-zone", "base-time", "forecast-day-offset", "include-extended-points"];

type Operation = { name: string; required: string[]; optional: string[] };
const operations = {
  grid: { name: "单点单要素", required: [...coordinate, ...range], optional: ["element", ...gridSeries] },
  "grid-elements": { name: "单点多要素", required: [...coordinate, "elements", ...range], optional: gridSeries },
  "grid-batch": { name: "多点批量", required: ["lons", "lats", "elements", ...range], optional: [...gridSeries, "unit"] },
  "grid-region": { name: "省市行政区格点", required: ["region-code", "level", "elements", ...range], optional: gridSeries },
  "grid-bbox": { name: "矩形范围格点", required: [...bounds, "element", "valid-time"], optional: gridInstant },
  "grid-profile": { name: "垂直廓线", required: [...coordinate, "element", "valid-time"], optional: [...gridInstant, "levels"] },
  "grid-base-times": { name: "可用起报时间", required: ["product-code"], optional: [] },
  station: { name: "单站点时序", required: [...stationProduct, "station-code", ...range], optional: stationSeries },
  "station-batch": { name: "多站点时序", required: [...stationProduct, "station-codes", ...range], optional: stationSeries },
  "station-region": { name: "区域站点（行政区码或四个边界坐标）", required: [...stationProduct, ...range], optional: ["region-code", ...bounds, ...stationSeries] },
  "station-list": { name: "站点信息", required: stationProduct, optional: ["station-code"] },
} satisfies Record<string, Operation>;
type Mode = keyof typeof operations;

function readApiKey(): string {
  const envKey = process.env.WEATHERAPI_KEY?.trim();
  if (envKey) return envKey;

  const explicitFile = process.env.WEATHERAPI_ENV_FILE?.trim();
  const file = explicitFile || ".env";
  try {
    const key = parseEnv(readFileSync(file, "utf8")).WEATHERAPI_KEY?.trim();
    if (key) return key;
  } catch (error) {
    if (explicitFile || (error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new Error(`无法读取天气密钥配置文件 ${file}。`);
    }
  }
  throw new Error("缺少 WEATHERAPI_KEY。请设置环境变量，或用 WEATHERAPI_ENV_FILE 指向含该变量的 .env 文件。");
}

function showHelp(mode?: Mode) {
  if (!mode) {
    console.log("用法：node <技能目录>/scripts/weather.ts <查询命令> [参数]\n");
    for (const [command, { name }] of Object.entries(operations)) console.log(`  ${command.padEnd(17)} ${name}`);
    console.log("\n使用 <查询命令> --help 查看参数。两种元数据查询（grid-base-times、station-list）支持免密钥调用。");
    return;
  }
  const operation = operations[mode];
  console.log(`${mode} · ${operation.name}`);
  console.log("必填参数：", operation.required.map(name => `--${name}`).join(" "));
  if (operation.optional.length) console.log("可选参数：", operation.optional.map(name => `--${name}`).join(" "));
  if (mode === "station-region") console.log("区域必填：传 --region-code，或完整提供 --lon-min --lat-min --lon-max --lat-max。");
}

function readOptions(mode: Mode, args: string[]) {
  const operation = operations[mode];
  const options: Record<string, {type: "string"}> = {};
  for (const name of [...operation.required, ...operation.optional]) options[name] = {type: "string"};
  // parseArgs treats a negative number as a new option unless it is in --name=value form.
  const normalized: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith("--") && Object.hasOwn(options, arg.slice(2)) && /^-(?:\d|\.\d)/.test(args[i + 1] ?? "")) {
      normalized.push(`${arg}=${args[++i]}`);
    } else {
      normalized.push(arg);
    }
  }
  let values: Record<string, string | undefined>;
  try {
    ({values} = parseArgs({args: normalized, options}));
  } catch {
    throw new Error(`查询参数有误，请使用 ${mode} --help 查看。`);
  }
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) {
    if (!value?.trim()) throw new Error(`参数 --${name} 不能为空。`);
    result[name] = value.trim();
  }
  for (const name of operation.required) {
    if (!result[name]) throw new Error(`缺少参数 --${name}。`);
  }
  return result;
}

async function query(mode: Mode, args: string[]) {
  const v = readOptions(mode, args);
  if (mode === "grid-base-times") return createGridWeatherApi().baseTimes({productCode: v["product-code"]});
  const product = {dataSource: v["data-source"], productCode: v["product-code"]};
  if (mode === "station-list") return listStations({...product, stationCode: v["station-code"]});

  const key = readApiKey();
  const time = {startTime: v["start-time"], endTime: v["end-time"], timeZone: v["time-zone"] ?? "UTC", baseTime: v["base-time"]};
  const station = {
    ...product, ...time, elements: v.elements,
    forecastDayOffset: v["forecast-day-offset"] === undefined ? undefined : Number(v["forecast-day-offset"]),
    includeExtendedPoints: v["include-extended-points"] === undefined ? undefined : Number(v["include-extended-points"]),
  };
  const rectangle = () => ({
    lonMin: Number(v["lon-min"]), latMin: Number(v["lat-min"]), lonMax: Number(v["lon-max"]), latMax: Number(v["lat-max"]),
  });
  switch (mode) {
    case "station": return createStationWeatherApi(key)({...station, stationCode: v["station-code"]});
    case "station-batch": return createStationBatchWeatherApi(key)({...station, stationCodes: v["station-codes"]});
    case "station-region": {
      const regionCode = v["region-code"];
      if (regionCode && bounds.some(name => v[name] !== undefined)) throw new Error("行政区代码和坐标范围只能选一种。");
      if (!regionCode && !bounds.every(name => v[name] !== undefined)) throw new Error("请指定行政区代码或完整的四个边界坐标。");
      return createStationRegionWeatherApi(key)({...station, ...(regionCode ? {regionCode} : rectangle())});
    }
  }

  const grid = createGridWeatherApi(key);
  const units = {
    productCode: v["product-code"], temperatureUnit: v["temperature-unit"], windSpeedUnit: v["wind-speed-unit"],
    precipitationUnit: v["precipitation-unit"], pressureUnit: v["pressure-unit"],
    specificHumidityUnit: v["specific-humidity-unit"], radiationUnit: v["radiation-unit"],
  };
  const series = {...units, ...time, timeResolution: v["time-resolution"]};
  const instant = {...units, validTime: v["valid-time"], baseTime: v["base-time"], element: v.element};
  const point = () => ({lon: Number(v.lon), lat: Number(v.lat)});
  switch (mode) {
    case "grid": {
      const element = v.element ?? "t2m";
      return grid.point({...point(), ...series, element, temperatureUnit: units.temperatureUnit ?? (element === "t2m" ? "Celsius" : undefined)});
    }
    case "grid-elements": return grid.pointElements({...point(), ...series, elements: v.elements});
    case "grid-batch": return grid.batch({...series, lons: v.lons, lats: v.lats, elements: v.elements, unit: v.unit});
    case "grid-region": return grid.region({...series, regionCode: v["region-code"], level: v.level, elements: v.elements});
    case "grid-bbox": return grid.bbox({...instant, ...rectangle()});
    case "grid-profile": return grid.verticalProfile({...instant, ...point(), levels: v.levels});
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === "--help") return showHelp();
  if (!Object.hasOwn(operations, command)) throw new Error("查询命令无效，请使用 --help 查看命令列表。");
  const mode = command as Mode;
  if (args.includes("--help")) return showHelp(mode);
  console.log(JSON.stringify(await query(mode, args)));
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "天气查询失败。");
  process.exitCode = 1;
}
