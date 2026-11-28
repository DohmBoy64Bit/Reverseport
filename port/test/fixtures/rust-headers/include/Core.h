#pragma once
#include <cstdint>

struct Vec2 { float x, y; };
struct Vec3 { float x, y, z; };
struct Vec4 { float x, y, z, w; };

struct Rect { float x, y, w, h; };
struct Circle { float x, y, r; };
struct Ray { Vec3 origin, direction; };
struct Hit { Vec3 point, normal; float t; };

Vec2 add2(Vec2 a, Vec2 b);
Vec3 add3(Vec3 a, Vec3 b);
Vec4 add4(Vec4 a, Vec4 b);
Vec2 sub2(Vec2 a, Vec2 b);
Vec3 sub3(Vec3 a, Vec3 b);
Vec2 mul2(Vec2 a, float s);
Vec3 mul3(Vec3 a, float s);
float dot2(Vec2 a, Vec2 b);
float dot3(Vec3 a, Vec3 b);
Vec3 cross3(Vec3 a, Vec3 b);
float length2(Vec2 v);
float length3(Vec3 v);
Vec2 normalize2(Vec2 v);
Vec3 normalize3(Vec3 v);

bool overlaps(Rect a, Rect b);
bool contains(Circle c, Vec2 p);
bool intersect(Ray r, Circle c, Hit* out);
bool intersect(Ray r, Rect rect, Hit* out);
float distance(Vec2 a, Vec2 b);
float distance(Vec3 a, Vec3 b);

void clamp2(Vec2* v, Vec2 lo, Vec2 hi);
void clamp3(Vec3* v, Vec3 lo, Vec3 hi);
Vec2 lerp2(Vec2 a, Vec2 b, float t);
Vec3 lerp3(Vec3 a, Vec3 b, float t);
float sign(float v);
float radians(float degrees);
float degrees(float radians);
