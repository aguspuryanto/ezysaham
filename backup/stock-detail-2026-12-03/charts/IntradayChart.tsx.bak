"use client";
import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import {
  BaselineSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  createChart,
  type UTCTimestamp,
} from "lightweight-charts";
import type { IntradaySeries } from "@/lib/types";
import { CHART_COLORS } from "./CandlestickChart";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/**
 * Chart intraday 1 hari (per menit) atau 5 hari (per 5 menit): garis harga dengan area hijau di atas penutupan sebelumnya
 * dan merah di bawahnya, plus garis putus-putus "Penutupan sebelumnya" dan volume per menit.
 * Waktu sudah digeser ke WIB di server, jadi sumbu menampilkan jam bursa.
 */
export default function IntradayChart({
  data,
  height = 420,
  baseLabel = "Penutupan sebelumnya",
}: {
  data: IntradaySeries;
  height?: number;
  /** Label garis acuan: penutupan sebelum sesi pertama di data. */
  baseLabel?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";

  useEffect(() => {
    const el = ref.current;
    if (!el || !data.points.length) return;
    const text = dark ? "#a1a7b3" : "#5b6270";
    const grid = dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)";
    const border = dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.12)";
    const base = data.prevClose ?? data.points[0].value;
    const multiDay = data.date !== data.endDate;

    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: text, fontFamily: "inherit", attributionLogo: false },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      rightPriceScale: { borderColor: border, scaleMargins: { top: 0.08, bottom: 0.22 } },
      timeScale: { borderColor: border, timeVisible: true, secondsVisible: false, fixLeftEdge: true, fixRightEdge: true },
      crosshair: { mode: CrosshairMode.Magnet },
      localization: {
        priceFormatter: (p: number) => p.toLocaleString("id-ID", { maximumFractionDigits: 2 }),
        // Waktu sudah dalam WIB (digeser di server): format sebagai UTC agar tidak tergeser lagi.
        // 5 hari: sertakan tanggal agar jelas sesi yang mana.
        timeFormatter: (t: number) => {
          const d = new Date(t * 1000);
          const hm = d.toISOString().slice(11, 16).replace(":", ".");
          return multiDay ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${hm}` : hm;
        },
      },
    });

    const line = chart.addSeries(BaselineSeries, {
      baseValue: { type: "price", price: base },
      topLineColor: CHART_COLORS.up,
      topFillColor1: "rgba(22,163,74,0.28)",
      topFillColor2: "rgba(22,163,74,0.04)",
      bottomLineColor: CHART_COLORS.down,
      bottomFillColor1: "rgba(220,38,38,0.04)",
      bottomFillColor2: "rgba(220,38,38,0.28)",
      lineWidth: 2,
      priceLineVisible: false,
    });
    line.setData(data.points.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    if (data.prevClose != null) {
      line.createPriceLine({
        price: data.prevClose,
        color: text,
        lineStyle: LineStyle.Dotted,
        lineWidth: 1,
        axisLabelVisible: true,
        // Di layar sempit label menutupi garis; keterangan di atas chart sudah menyebut harganya.
        title: el.clientWidth < 500 ? "" : baseLabel,
      });
    }

    const vol = chart.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    vol.setData(
      data.points.map((p, i) => ({
        time: p.time as UTCTimestamp,
        value: p.volume,
        color: p.value >= (i ? data.points[i - 1].value : base) ? "rgba(22,163,74,0.35)" : "rgba(220,38,38,0.35)",
      })),
    );

    chart.timeScale().fitContent();
    const ro = new ResizeObserver(([entry]) => chart.applyOptions({ width: Math.floor(entry.contentRect.width) }));
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [data, dark, height, baseLabel]);

  return <div ref={ref} className="w-full" style={{ height }} />;
}
