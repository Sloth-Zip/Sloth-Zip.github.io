[Name Art](/name-art/) draws pictures from my name written in many scripts. The rose is a real 3D object.

## Points first

The code builds the flower as a cloud of points. Each point has a place (x, y, z) and a colour. The petals come in three rings, each lower and wider than the one inside it.

## Turning it

Every frame, each point is rotated with a little trigonometry. Points farther away are drawn smaller, which is what makes it look deep.

```
x2 = x * cos(angle) + z * sin(angle)
z2 = z * cos(angle) - x * sin(angle)
```

## Keeping it fast

Drawing text is slow. So each letter is drawn once onto a hidden sheet, then copied from that sheet every frame. Far letters are drawn first so near ones cover them.
