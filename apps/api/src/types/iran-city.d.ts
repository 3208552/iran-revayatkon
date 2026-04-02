declare module 'iran-city' {
  export type IranProvinceRecord = {
    id: number;
    name: string;
    slug: string;
  };

  export type IranCityRecord = {
    id: number;
    name: string;
    slug: string;
    province_id: number;
  };

  const iranCity: {
    allProvinces(): IranProvinceRecord[];
    citiesOfProvince(provinceId: number): IranCityRecord[];
  };

  export default iranCity;
}
