export interface ChartSlice {
  name: string;
  value: number;
  color: string;
}

export function filterChartSlices(data: ChartSlice[]): ChartSlice[] {
  return data.filter((item) => item.value > 0);
}
