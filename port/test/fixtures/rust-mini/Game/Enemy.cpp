#include "Player.h"

void update_enemy(Player& player, float dt) {
    player.position = add(player.position, { 0, 0, dt });
}
