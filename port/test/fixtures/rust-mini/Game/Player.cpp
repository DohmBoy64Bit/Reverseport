#include "Player.h"

void Player::update(float dt) { position = add(position, { dt, 0, 0 }); }
void Player::take_damage(int amount) { health -= amount; if (health < 0) health = 0; }
