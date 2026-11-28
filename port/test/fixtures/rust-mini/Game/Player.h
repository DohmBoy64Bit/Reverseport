#pragma once
#include "../Engine/Math.h"

class Player {
public:
    Vec3 position;
    int health = 100;
    void update(float dt);
    void take_damage(int amount);
};
