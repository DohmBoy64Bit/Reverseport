use crate::engine::math::{add, Vec3};

pub struct Player { pub position: Vec3, pub health: i32 }

impl Player {
    pub fn new() -> Self { Self { position: Vec3 { x: 0.0, y: 0.0, z: 0.0 }, health: 100 } }
    pub fn update(&mut self, dt: f32) { self.position = add(self.position, Vec3 { x: dt, y: 0.0, z: 0.0 }); }
    pub fn take_damage(&mut self, amount: i32) { self.health = (self.health - amount).max(0); }
}
