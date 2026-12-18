import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { formatChartValue, VisualizationRenderer } from "@/components/VisualizationRenderer";

describe("VisualizationRenderer", () => {
  it("formats currency and plain numbers", () => {
    expect(formatChartValue(1_500_000, "VND")).toMatch(/₫$/);
    expect(formatChartValue(1234)).toBe(new Intl.NumberFormat("vi-VN").format(1234));
  });

  it("renders a donut legend", () => {
    render(
      <VisualizationRenderer
        visualization={{
          type: "donut",
          title: "Khách hàng",
          data: [
            { label: "Tiềm năng", value: 3 },
            { label: "Cần chú ý", value: 2 },
          ],
        }}
      />,
    );
    expect(screen.getByText("Khách hàng")).toBeInTheDocument();
    expect(screen.getByText("Tiềm năng")).toBeInTheDocument();
  });

  it("renders a bar chart with its description", () => {
    render(
      <VisualizationRenderer
        visualization={{ type: "bar", title: "Quá hạn", description: "Số ngày trễ", unit: "ngày", data: [{ label: "Việc A", value: 4 }] }}
      />,
    );
    expect(screen.getByText("Số ngày trễ")).toBeInTheDocument();
  });
});
