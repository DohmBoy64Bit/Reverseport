// A dependency-free trace recorder for Rust ports. Rust has no reflection, so the
// game passes the values it wants recorded; the comparer only needs the JSON shape.
import { RPError } from './util.mjs';

const jsonString = s => JSON.stringify(String(s));

export function rustTraceHarness({ track = 'std', ticks = 300, properties = ['position'], file = 'reverseport-trace.json' } = {}) {
  const t = String(track ?? 'std').toLowerCase();
  if (!['std', 'bevy', 'wgpu'].includes(t)) throw new RPError('INVALID_ARGUMENT', `Unknown Rust track "${track}". Available: std, bevy, wgpu.`);
  const props = properties.map(p => String(p));
  const label = `rust-${t}`;
  const text = `// ReversePort trace harness (Rust, ${t} track).
// Wire it into the fixed-step loop, not the variable frame update:
//   let mut trace = Trace::new(${jsonString(label)}, 60, 12345, &${JSON.stringify(props)});
//   trace.tick(&[(${jsonString(props[0] ?? 'position')}, TraceValue::Vec3([p.x, p.y, p.z]))]);
//   trace.finish().unwrap();
// Run the original and the port from the same start, then:
//   port_trace { action: "compare", a: <original>, b: <port> }

use std::fs::File;
use std::io::Write;

pub enum TraceValue {
    F64(f64),
    I64(i64),
    Bool(bool),
    Vec3([f64; 3]),
    Vec4([f64; 4]),
}

impl TraceValue {
    fn json(&self) -> String {
        match self {
            TraceValue::F64(v) => format!("{}", v),
            TraceValue::I64(v) => format!("{}", v),
            TraceValue::Bool(v) => if *v { "true".to_string() } else { "false".to_string() },
            TraceValue::Vec3(v) => format!("[{},{},{}]", v[0], v[1], v[2]),
            TraceValue::Vec4(v) => format!("[{},{},{},{}]", v[0], v[1], v[2], v[3]),
        }
    }
}

/// SplitMix64: the same seed gives the same sequence in both implementations.
pub struct SplitMix64 {
    state: u64,
}

impl SplitMix64 {
    pub fn new(seed: u64) -> Self {
        Self { state: seed }
    }

    pub fn next_u64(&mut self) -> u64 {
        self.state = self.state.wrapping_add(0x9E3779B97F4A7C15);
        let mut z = self.state;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58476D1CE4E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D049BB133111EB);
        z ^ (z >> 31)
    }

    pub fn next_f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / ((1u64 << 53) as f64)
    }
}

pub struct Trace {
    label: String,
    tick_rate: u32,
    rng: SplitMix64,
    properties: Vec<String>,
    rows: Vec<String>,
    tick: u32,
    file: String,
}

impl Trace {
    pub fn new(label: &str, tick_rate: u32, seed: u64, properties: &[&str]) -> Self {
        Self {
            label: label.to_string(),
            tick_rate,
            rng: SplitMix64::new(seed),
            properties: properties.iter().map(|p| p.to_string()).collect(),
            rows: Vec::new(),
            tick: 0,
            file: ${jsonString(file)}.to_string(),
        }
    }

    pub fn rng(&mut self) -> &mut SplitMix64 {
        &mut self.rng
    }

    pub fn tick(&mut self, values: &[(&str, TraceValue)]) {
        let mut fields = Vec::new();
        for (name, value) in values {
            fields.push(format!("\\"{}\\":{}", name, value.json()));
        }
        self.rows.push(format!("{{\\"t\\":{},{}}}", self.tick, fields.join(",")));
        self.tick += 1;
    }

    pub fn finish(&mut self) -> std::io::Result<()> {
        let props = self.properties.iter().map(|p| format!("\\"{}\\"", p)).collect::<Vec<_>>().join(",");
        let text = format!(
            "{{\\"engine\\":\\"{}\\",\\"tickRate\\":{},\\"properties\\":[{}],\\"ticks\\":[{}]}}",
            self.label,
            self.tick_rate,
            props,
            self.rows.join(",")
        );
        let mut out = File::create(&self.file)?;
        out.write_all(text.as_bytes())
    }
}
`;
  return { engine: 'rust', track: t, fileName: 'ReversePortTrace.rs', text, where: 'the game crate (src/ReversePortTrace.rs), wired into the fixed-step loop', ticks, properties: props, format: 'same JSON as the other harnesses' };
}
