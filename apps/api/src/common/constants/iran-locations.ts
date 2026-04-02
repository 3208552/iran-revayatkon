import * as iranCityPackage from 'iran-city';
import type { IranCityRecord, IranProvinceRecord } from 'iran-city';

export type IranLocationOption = {
  id: number;
  name: string;
  slug: string;
};

export type IranProvinceWithCities = IranLocationOption & {
  cities: IranLocationOption[];
};

type IranCityApi = {
  allProvinces(): IranProvinceRecord[];
  citiesOfProvince(provinceId: number): IranCityRecord[];
};

const iranCity =
  ((iranCityPackage as { default?: IranCityApi }).default ??
    (iranCityPackage as unknown as IranCityApi));

function sortByName<T extends { name: string }>(items: T[]) {
  return [...items].sort((left, right) =>
    left.name.localeCompare(right.name, 'fa'),
  );
}

function dedupeByName<T extends { name: string }>(items: T[]) {
  const map = new Map<string, T>();
  items.forEach((item) => {
    if (!map.has(item.name)) {
      map.set(item.name, item);
    }
  });
  return [...map.values()];
}

function normalizeProvince(province: IranProvinceRecord): IranProvinceWithCities {
  const cities = dedupeByName(
    iranCity.citiesOfProvince(province.id).map((city: IranCityRecord) => ({
      id: city.id,
      name: city.name,
      slug: city.slug,
    })),
  );

  return {
    id: province.id,
    name: province.name,
    slug: province.slug,
    cities: sortByName(cities),
  };
}

export const IRAN_PROVINCES = sortByName(
  iranCity
    .allProvinces()
    .map((province: IranProvinceRecord) => normalizeProvince(province)),
);
