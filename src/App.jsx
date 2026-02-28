import { Layout, Table, Tag, Card, Row, Col, Typography } from "antd";
import { Stage, Layer, Rect, Circle, Text, Line, Group } from "react-konva";
import useLiveWS from "./hooks/useLiveWS";

const { Header, Content } = Layout;
const { Title } = Typography;

// World (virtual) map size
const MAP_WIDTH = 1600;
const MAP_HEIGHT = 900;

// Stage visible area (screen-fit prototype)
const STAGE_WIDTH = 1100;
const STAGE_HEIGHT = 720;

// Scale down whole world so all zones fully visible
const SCALE = 0.68;

// Zone-wise paths (roads)
const ZONE_PATHS = {
  Loading: {
    stroke: "#94a3b8",
    width: 10,
    points: [70, 90, 430, 90, 430, 330, 70, 330, 70, 90],
  },
  QC: {
    stroke: "#a3bffa",
    width: 10,
    points: [620, 140, 980, 140, 980, 380, 620, 380, 620, 140],
  },
  Dispatch: {
    stroke: "#fca5a5",
    width: 10,
    points: [1120, 540, 1480, 540, 1480, 780, 1120, 780, 1120, 540],
  },
};

// ---------- Geometry helpers ----------
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function nearestPointOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;

  const ab2 = abx * abx + aby * aby;
  if (ab2 === 0) {
    const d2 = (px - ax) ** 2 + (py - ay) ** 2;
    return { x: ax, y: ay, d2 };
  }

  let t = (apx * abx + apy * aby) / ab2;
  t = clamp(t, 0, 1);

  const x = ax + t * abx;
  const y = ay + t * aby;

  const dx = px - x;
  const dy = py - y;

  return { x, y, d2: dx * dx + dy * dy };
}

function snapToPolyline(px, py, points) {
  let best = { x: px, y: py, d2: Infinity };

  for (let i = 0; i < points.length - 3; i += 2) {
    const ax = points[i];
    const ay = points[i + 1];
    const bx = points[i + 2];
    const by = points[i + 3];

    const cand = nearestPointOnSegment(px, py, ax, ay, bx, by);
    if (cand.d2 < best.d2) best = cand;
  }

  return best;
}

function normalizeZoneName(zone) {
  const z = String(zone || "").toLowerCase();
  if (z.includes("load")) return "Loading";
  if (z.includes("qc")) return "QC";
  if (z.includes("dispatch")) return "Dispatch";
  return null;
}

function normalizeMoving(v) {
  return v === true || v === 1 || v === "1" || String(v).toLowerCase() === "true";
}

function normalizeNumber(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export default function App() {
  const { connected, updates } = useLiveWS("ws://localhost:8000/ws/live/");

  // ✅ ignore non-telemetry ws messages (status, etc.)
  const telemetryOnly = (updates || []).filter((t) => t && t.id);

  // ✅ snap positions to zone paths + safe fields
  const snappedUpdates = telemetryOnly
    .map((t) => {
      const id = t.id ?? t.trolleyId ?? t.trolley_id ?? t.deviceId ?? t.device_id;
      if (!id) return null;

      const rawX = t.x ?? t.posX ?? t.pos_x ?? 100;
      const rawY = t.y ?? t.posY ?? t.pos_y ?? 100;

      const safeX = normalizeNumber(rawX, 100);
      const safeY = normalizeNumber(rawY, 100);

      const zoneKey = normalizeZoneName(t.zone);
      const moving = normalizeMoving(t.moving);
      const speed = normalizeNumber(t.speed, 0);

      if (!zoneKey || !ZONE_PATHS[zoneKey]) {
        return { ...t, id, x: safeX, y: safeY, zoneKey: null, moving, speed };
      }

      const snapped = snapToPolyline(safeX, safeY, ZONE_PATHS[zoneKey].points);
      return { ...t, id, x: snapped.x, y: snapped.y, zoneKey, moving, speed };
    })
    .filter(Boolean);

  const total = snappedUpdates.length;
  const movingCount = snappedUpdates.filter((t) => t.moving).length;
  const stopped = snappedUpdates.filter((t) => !t.moving).length;

  const columns = [
    { title: "Trolley", dataIndex: "id" },
    { title: "Zone", dataIndex: "zone" },
    {
      title: "Status",
      render: (_, r) =>
        r.moving ? <Tag color="green">MOVING</Tag> : <Tag color="orange">STOPPED</Tag>,
    },
    {
      title: "Speed",
      render: (_, r) => (r.speed ?? 0).toFixed ? r.speed.toFixed(2) : r.speed,
    },
  ];

  return (
    <Layout style={{ height: "100vh", background: "#f0f2f5" }}>
      <Header style={{ background: "#001529", color: "#fff" }}>
        <Title level={4} style={{ color: "#fff", margin: 0 }}>
          🏭 Live Trolley Tracking {connected ? "🟢" : "🔴"}
        </Title>
      </Header>

      <Content style={{ padding: 20 }}>
        {/* Top stats */}
        <Row gutter={16} style={{ marginBottom: 20 }}>
          <Col span={6}>
            <Card>Total: {total}</Card>
          </Col>
          <Col span={6}>
            <Card>Moving: {movingCount}</Card>
          </Col>
          <Col span={6}>
            <Card>Stopped: {stopped}</Card>
          </Col>
          <Col span={6}>
            <Card>Status: {connected ? "Live" : "Disconnected"}</Card>
          </Col>
        </Row>

        {/* Map + Table */}
        <Row gutter={16} style={{ height: "82vh" }}>
          {/* MAP AREA */}
          <Col span={16} style={{ height: "100%" }}>
            <Card style={{ height: "100%", overflow: "hidden" }}>
              <Stage width={STAGE_WIDTH} height={STAGE_HEIGHT}>
                <Layer>
                  <Group scaleX={SCALE} scaleY={SCALE}>
                    {/* Background */}
                    <Rect x={0} y={0} width={MAP_WIDTH} height={MAP_HEIGHT} fill="#0b1220" />

                    {/* Zones */}
                    <Rect x={50} y={50} width={400} height={300} fill="#1f2a3a" />
                    <Text x={60} y={60} text="Loading Zone" fill="white" />

                    <Rect x={600} y={100} width={400} height={300} fill="#1f2a3a" />
                    <Text x={610} y={110} text="QC Zone" fill="white" />

                    <Rect x={1100} y={500} width={400} height={300} fill="#1f2a3a" />
                    <Text x={1110} y={510} text="Dispatch Zone" fill="white" />

                    {/* Paths */}
                    {Object.entries(ZONE_PATHS).map(([key, path]) => (
                      <Line
                        key={key}
                        points={path.points}
                        stroke={path.stroke}
                        strokeWidth={path.width}
                        lineCap="round"
                        lineJoin="round"
                        opacity={0.95}
                      />
                    ))}

                    {/* Debug */}
                    <Text
                      x={20}
                      y={20}
                      text={`Dots: ${snappedUpdates.length} | WS: ${connected ? "ON" : "OFF"}`}
                      fill="#fff"
                    />

                    {/* Trolley dots */}
                    {snappedUpdates.map((t) => (
                      <Group key={t.id}>
                        <Circle x={t.x} y={t.y} radius={10} fill={t.moving ? "lime" : "orange"} />
                        <Text x={t.x + 12} y={t.y - 8} text={String(t.id)} fill="#fff" fontSize={14} />
                      </Group>
                    ))}
                  </Group>
                </Layer>
              </Stage>
            </Card>
          </Col>

          {/* TABLE AREA */}
          <Col span={8} style={{ height: "100%" }}>
            <Card
              style={{ height: "100%", display: "flex", flexDirection: "column" }}
              styles={{
                body: {
                  flex: 1,
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                },
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: 10 }}>Live Trolleys</div>

              <div style={{ flex: 1, overflow: "auto" }}>
                <Table
                  size="small"
                  rowKey="id"
                  columns={columns}
                  dataSource={snappedUpdates}
                  pagination={{ pageSize: 12 }}
                  scroll={{ y: 720 }}
                />
              </div>
            </Card>
          </Col>
        </Row>
      </Content>
    </Layout>
  );
}