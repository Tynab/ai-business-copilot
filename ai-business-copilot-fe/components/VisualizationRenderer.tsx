"use client";

import { BarChart3 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { money } from "@/lib/format";
import type { Visualization } from "@/lib/types";

export const CHART_COLORS = ["#6c4ff8", "#35a873", "#e7a23c", "#4a8bd8", "#d9586a"];

export const formatChartValue = (value: number, unit?: string | null) =>
  unit === "VND" ? money(value) : new Intl.NumberFormat("vi-VN").format(value);

function ChartHeader({ visualization }: { visualization: Visualization }) {
  return (
    <header>
      <BarChart3 size={16} />
      <div>
        <strong>{visualization.title}</strong>
        {visualization.description && <span>{visualization.description}</span>}
      </div>
    </header>
  );
}

export function VisualizationRenderer({ visualization }: { visualization: Visualization }) {
  const unit = visualization.unit;

  if (visualization.type === "kpi") {
    return (
      <section className="chat-chart">
        <ChartHeader visualization={visualization} />
        <div className="chat-kpis">
          {visualization.data.map((item) => (
            <div key={item.label}>
              <span>{item.label}</span>
              <strong>{formatChartValue(item.value, item.unit ?? unit)}</strong>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (visualization.type === "donut") {
    return (
      <section className="chat-chart">
        <ChartHeader visualization={visualization} />
        <div className="donut-layout">
          <ResponsiveContainer width="55%" height={180}>
            <PieChart>
              <Pie data={visualization.data} dataKey="value" nameKey="label" innerRadius={48} outerRadius={72} paddingAngle={3}>
                {visualization.data.map((item, index) => (
                  <Cell key={item.label} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => formatChartValue(Number(value), unit)} />
            </PieChart>
          </ResponsiveContainer>
          <div className="chart-legend">
            {visualization.data.map((item, index) => (
              <div key={item.label}>
                <i style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                <span>{item.label}</span>
                <strong>{formatChartValue(item.value, unit)}</strong>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="chat-chart">
      <ChartHeader visualization={visualization} />
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={visualization.data} margin={{ top: 12, right: 8, left: 4, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ece9f1" />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis
            tick={{ fontSize: 9 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(value: number) => (unit === "VND" ? `${Math.round(value / 1_000_000)}tr` : String(value))}
          />
          <Tooltip formatter={(value) => formatChartValue(Number(value), unit)} />
          <Bar dataKey="value" fill="#6c4ff8" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </section>
  );
}
