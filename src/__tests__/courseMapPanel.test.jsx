// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "../i18n/index.js";

const webgl = vi.hoisted(() => ({ ok: true }));
vi.mock("../lib/mapConfig.js", async (orig) => ({ ...(await orig()), webglSupported: () => webgl.ok }));
vi.mock("../components/CourseMap.jsx", () => ({ default: () => <div data-testid="map2d" /> }));
vi.mock("../components/CourseMap3D.jsx", () => ({
  default: ({ mode, playing, onFail }) => (
    <div data-testid="map3d" data-mode={mode} data-playing={String(playing)}>
      <button onClick={() => onFail("load")}>fail</button>
    </div>
  ),
}));
const { default: CourseMapPanel } = await import("../components/CourseMapPanel.jsx");

const path = [{ lat: 45, lon: 6, km: 0 }, { lat: 45.01, lon: 6.01, km: 1.5 }];
const props = { path, distanceKm: 1.5, stations: [], scrubKm: null, onScrub: () => {}, playing: false, onPlayingChange: () => {} };

describe("the plan page's course map", () => {
  beforeEach(() => { webgl.ok = true; localStorage.clear(); });
  afterEach(cleanup);

  it("shows the 3D map, and remembers a switch to 2D", async () => {
    const { unmount } = render(<CourseMapPanel {...props} />);
    expect((await screen.findByTestId("map3d")).dataset.mode).toBe("3d");
    fireEvent.click(screen.getByRole("button", { name: "2D" }));
    expect(screen.getByTestId("map3d").dataset.mode).toBe("2d");
    expect(screen.queryByRole("button", { name: /fly through/i })).toBeNull();
    unmount();
    render(<CourseMapPanel {...props} />);
    expect((await screen.findByTestId("map3d")).dataset.mode).toBe("2d");
  });

  it("starts and stops a fly-through, and stops it when switching to 2D", async () => {
    const onPlayingChange = vi.fn();
    const { rerender } = render(<CourseMapPanel {...props} onPlayingChange={onPlayingChange} />);
    await screen.findByTestId("map3d");
    fireEvent.click(screen.getByRole("button", { name: /fly through/i }));
    expect(onPlayingChange).toHaveBeenLastCalledWith(true);
    rerender(<CourseMapPanel {...props} playing onPlayingChange={onPlayingChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(onPlayingChange).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole("button", { name: "2D" }));
    expect(onPlayingChange).toHaveBeenLastCalledWith(false);
  });

  it("falls back to the flat map without WebGL, or when the 3D map fails, and says so only for a failure", async () => {
    webgl.ok = false;
    const { unmount } = render(<CourseMapPanel {...props} />);
    expect(screen.getByTestId("map2d")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    unmount();

    webgl.ok = true;
    render(<CourseMapPanel {...props} />);
    fireEvent.click(await screen.findByRole("button", { name: "fail" }));
    expect(screen.getByTestId("map2d")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/couldn't load/);
  });
});
