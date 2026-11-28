use crate::game::player::Player;
use crate::engine::math::{add, Vec3};

pub fn update_enemy(player: &mut Player, dt: f32) {
    player.position = add(player.position, Vec3 { x: 0.0, y: 0.0, z: dt });
}
