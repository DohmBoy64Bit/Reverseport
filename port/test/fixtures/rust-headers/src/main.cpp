#include "../include/Core.h"

int main() {
    Vec3 p = add3({ 1, 2, 3 }, { 4, 5, 6 });
    return (int)length3(p);
}
