// Scene trees to Rust: a Bevy spawner or a wgpu scene-graph literal.
// The geometry, materials and physics are deliberately left as PORT: notes.

const f = n => Number(n ?? 0).toFixed(4);
const q = s => JSON.stringify(String(s ?? 'Node'));

export function bevySceneModule(tree, { name = 'Scene' } = {}) {
  let n = 0;
  const lines = [];
  const visit = (node, parent) => {
    const v = `e${n++}`;
    const t = node.transform ?? {};
    const p = t.position ?? [0, 0, 0];
    const r = t.rotation ?? [0, 0, 0, 1];
    const s = t.scale ?? [1, 1, 1];
    lines.push(`    let ${v} = commands.spawn((Transform { translation: Vec3::new(${f(p[0])}, ${f(p[1])}, ${f(p[2])}), rotation: Quat::from_xyzw(${f(r[0])}, ${f(r[1])}, ${f(r[2])}, ${f(r[3])}), scale: Vec3::new(${f(s[0])}, ${f(s[1])}, ${f(s[2])}) }, Name::new(${q(node.name)}))).id();`);
    lines.push(`    // source: ${String(node.type ?? 'Node')} ${q(node.name)}`);
    if (node.type && !/^(Node|Node3D|Spatial|Empty)$/i.test(String(node.type))) lines.push(`    // PORT: map the ${String(node.type)} components for ${q(node.name)} (mesh, light, collider, script)`);
    if (parent) lines.push(`    commands.entity(${parent}).add_child(${v});`);
    for (const c of node.children ?? []) visit(c, v);
  };
  visit(tree, null);
  return `// ReversePort scene spawner for Bevy: ${name}.
// Geometry, materials, lights and physics are PORT: notes; add the components by hand.
use bevy::prelude::*;

pub fn spawn_scene(commands: &mut Commands) {
${lines.join('\n')}
}
`;
}

export function wgpuSceneModule(tree, { name = 'Scene' } = {}) {
  const literal = (node, indent) => {
    const t = node.transform ?? {};
    const p = t.position ?? [0, 0, 0], r = t.rotation ?? [0, 0, 0, 1], s = t.scale ?? [1, 1, 1];
    const pad = ' '.repeat(indent);
    const children = node.children ?? [];
    const kids = children.length
      ? `vec![\n${children.map(c => literal(c, indent + 8)).join(',\n')}\n${pad}    ]`
      : 'vec![]';
    return `${pad}SceneNode {
${pad}    name: ${q(node.name)},
${pad}    translation: [${f(p[0])}, ${f(p[1])}, ${f(p[2])}],
${pad}    rotation: [${f(r[0])}, ${f(r[1])}, ${f(r[2])}, ${f(r[3])}],
${pad}    scale: [${f(s[0])}, ${f(s[1])}, ${f(s[2])}],
${pad}    children: ${kids},
${pad}}`;
  };
  return `// ReversePort scene graph for the wgpu track: ${name}.
// Build meshes, pipelines and materials from this tree; nothing here is drawn yet.
pub struct SceneNode {
    pub name: &'static str,
    pub translation: [f32; 3],
    pub rotation: [f32; 4],
    pub scale: [f32; 3],
    pub children: Vec<SceneNode>,
}

pub fn scene() -> SceneNode {
    ${literal(tree, 4)}
}
`;
}

export function rustSceneModule(tree, { track = 'bevy', name = 'Scene' } = {}) {
  return track === 'bevy' ? bevySceneModule(tree, { name }) : wgpuSceneModule(tree, { name });
}
