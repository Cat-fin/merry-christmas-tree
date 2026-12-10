(function (factory) {
  if (typeof module === 'object') module.exports = factory(require('./geometry'))
  else window.ChristmasSettings = factory(window.ChristmasGeometry)
})(function ({ Mesh, unit, randomSeed, tint }) {
  function snowCap(mesh, { angle, reach, points }, random) {
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const samples = points.map(([x, y, z]) => [cos * x + sin * z, -sin * x + cos * z, y])
    const feather = 0.047 + Math.min(reach * 0.041, 0.056)
    const support = 0.095 + Math.min(reach * 0.056, 0.079)
    const height = 0.037 + Math.min(reach * 0.039, 0.063) + random() * 0.024
    const arrival = 0.09 + random() * 0.59
    const wave = random() * 6
    const cols = 16
    const rows = 11
    const lowU = Math.min(...samples.map(point => point[0])) - feather
    const highU = Math.max(...samples.map(point => point[0])) + feather
    const lowV = Math.min(...samples.map(point => point[1])) - feather
    const highV = Math.max(...samples.map(point => point[1])) + feather
    const du = (highU - lowU) / cols
    const dv = (highV - lowV) / rows
    const baseColor = tint([0.87, 0.925, 0.953], 0.94 + random() * 0.10)
    const grid = []
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= cols; col++) {
        const u = lowU + col * du
        const v = lowV + row * dv
        let sum = 0
        let top = 0
        let nearest = Infinity
        let nearestY = samples[0][2]
        for (const [su, sv, sy] of samples) {
          const distance = Math.hypot(u - su, v - sv)
          if (distance < nearest) {
            nearest = distance
            nearestY = sy
          }
          if (distance > support) continue
          const weight = (1 - distance / support) ** 3
          sum += weight
          top += weight * sy
        }
        const coverage = Math.max(0, 1 - nearest / feather)
        const fullness = Math.min(1, sum * 0.43)
        const gentleMounds = 0.66 + 0.24 * Math.sin(u * 10 + wave + v * 2.4) + 0.10 * Math.cos(v * 18 - wave)
        const y = (sum ? top / sum : nearestY) - 0.016 + fullness * height * gentleMounds
        const boundaryDelay = 0.36 * (1 - Math.sqrt(coverage))
        const threshold = coverage > 0.045 ? Math.min(0.99, arrival + boundaryDelay) : 1.25
        grid.push({ position: [cos * u - sin * v, y, sin * u + cos * v], threshold,
          color: tint(baseColor, 0.87 + 0.14 * fullness) })
      }
    }
    const at = (col, row) => grid[row * (cols + 1) + col]
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= cols; col++) {
        const left = at(Math.max(0, col - 1), row).position[1]
        const right = at(Math.min(cols, col + 1), row).position[1]
        const near = at(col, Math.max(0, row - 1)).position[1]
        const far = at(col, Math.min(rows, row + 1)).position[1]
        const slopeU = (right - left) / (2 * du)
        const slopeV = (far - near) / (2 * dv)
        at(col, row).normal = unit([-cos * slopeU + sin * slopeV, 1, -sin * slopeU - cos * slopeV])
      }
    }
    function surface(...corners) {
      if (corners.every(point => point.threshold > 1)) return
      for (const p of corners) mesh.data.push(...p.position, ...p.normal, ...p.color, p.threshold)
    }
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const a = at(col, row)
        const b = at(col + 1, row)
        const c = at(col + 1, row + 1)
        const d = at(col, row + 1)
        surface(a, d, c)
        surface(a, c, b)
      }
    }
  }

  function snow(clusters) {
    const random = randomSeed(7312)
    const branches = new Mesh()
    for (const cluster of clusters) snowCap(branches, cluster, random)
    const flakes = []
    for (let i = 0; i < 165; i++) {
      flakes.push((random() - 0.5) * 11.8, random(), (random() - 0.5) * 11.5,
        0.54 + random() * 1.40, 0.11 + random() * 0.28)
    }
    return { branches, flakes }
  }

  function masonryArch(mesh, x, y, inner, outer, z, color) {
    const point = (theta, r, depth) => [x + Math.cos(theta) * r, y + Math.sin(theta) * r, depth]
    for (let i = 0; i < 11; i++) {
      const start = Math.PI * i / 11 + 0.013
      const end = Math.PI * (i + 1) / 11 - 0.013
      const face = tint(color, 0.83 + (i % 4) * 0.085)
      const a = point(start, outer, z)
      const b = point(end, outer, z)
      const c = point(end, inner, z)
      const d = point(start, inner, z)
      mesh.quad(a, b, c, d, face)
      mesh.quad(d, c, point(end, inner, z - 0.27), point(start, inner, z - 0.27), tint(face, 0.67))
      mesh.quad(b, a, point(start, outer, z - 0.23), point(end, outer, z - 0.23), tint(face, 1.08))
      mesh.quad(point(start, outer, z - 0.23), a, d, point(start, inner, z - 0.27), tint(face, 0.8))
      mesh.quad(b, point(end, outer, z - 0.23), point(end, inner, z - 0.27), c, tint(face, 0.92))
    }
  }

  function cabin() {
    const mesh = new Mesh()
    const flames = new Mesh()
    const glow = []
    const random = randomSeed(1236)
    const x = -2.86
    const z = -0.87
    const cream = [0.68, 0.54, 0.41]
    const taupe = [0.47, 0.36, 0.28]
    const walnut = [0.37, 0.21, 0.13]
    const floorColor = [0.29, 0.24, 0.20]
    // The fireplace and tree share the same shallow wood floor.
    mesh.box([-1.0, -0.235, -0.45], [7.5, 0.21, 5.1], floorColor)
    for (let row = 0; row < 13; row++) {
      const zb = -2.79 + row * 0.39
      mesh.box([-1.0, -0.136, zb], [7.47, 0.029, 0.373], tint(floorColor, 0.9 + random() * 0.28))
      for (let cut = 0; cut < 4; cut++) {
        mesh.box([-4.16 + cut * 1.80 + (row % 2) * 0.54, -0.12, zb], [0.012, 0.005, 0.373], tint(floorColor, 0.72))
      }
    }
    mesh.disc([0.03, -0.114, 0.20], 1.74, 60, [0.44, 0.29, 0.22])
    mesh.disc([0.03, -0.110, 0.20], 1.67, 60, [0.56, 0.39, 0.28])
    mesh.disc([0.03, -0.106, 0.20], 1.61, 60, [0.38, 0.25, 0.20])
    mesh.disc([0.03, -0.101, 0.20], 1.39, 60, [0.43, 0.29, 0.22])

    // Slab and stepped limestone plinth.
    mesh.box([x, -0.035, z + 0.13], [2.01, 0.14, 0.85], tint(taupe, 0.77))
    mesh.box([x, 0.043, z + 0.15], [2.01, 0.064, 0.86], tint(cream, 1.02))
    mesh.box([x, 0.091, z + 0.08], [1.86, 0.039, 0.70], cream)
    const archCenter = 0.77
    const throat = 0.48
    const outer = 0.72
    const front = z + 0.36
    mesh.box([x, 0.72, z - 0.275], [1.76, 1.38, 0.12], [0.155, 0.105, 0.08])
    for (let row = 0; row < 7; row++) {
      const y = 0.18 + row * 0.16
      for (let col = 0; col < 6; col++) {
        const brickX = x - 0.65 + col * 0.24 + (row % 2) * 0.065
        mesh.box([brickX, y, z - 0.206], [0.229, 0.148, 0.06], tint([0.33, 0.214, 0.16], 0.78 + random() * 0.43))
      }
    }
    for (const sign of [-1, 1]) {
      mesh.box([x + sign * 0.70, 0.80, z - 0.015], [0.38, 1.40, 0.65], taupe)
      for (let row = 0; row < 8; row++) {
        const y = 0.199 + row * 0.168
        const face = tint(cream, 0.79 + random() * 0.30)
        const left = row < 4 ? 0.47 : 0.70
        const right = 0.89 + random() * 0.022
        mesh.box([x + sign * (left + right) / 2, y, front - 0.017], [right - left, 0.148, 0.18], face)
      }
    }
    masonryArch(mesh, x, archCenter, throat, outer, front + 0.062, tint(cream, 1.02))
    mesh.box([x, 1.53, z + 0.03], [1.78, 0.10, 0.71], tint(cream, 0.85))
    mesh.box([x, 1.61, z + 0.064], [1.90, 0.065, 0.79], tint(walnut, 0.86))
    mesh.box([x, 1.683, z + 0.075], [2.01, 0.087, 0.85], tint(walnut, 1.21))
    mesh.box([x, 1.728, z + 0.074], [1.95, 0.031, 0.80], tint(walnut, 1.44))
    for (let i = 0; i < 7; i++) {
      const zb = z - 0.20 + i * 0.091
      mesh.box([x, 1.745, zb], [1.78, 0.004, 0.012], tint(walnut, 1.31 + (i % 3) * 0.09))
    }

    // Raised grate, cross-laid logs, char and embers recessed into the opening.
    const iron = [0.19, 0.15, 0.13]
    for (const sign of [-1, 1]) mesh.box([x + sign * 0.30, 0.15, z + 0.04], [0.07, 0.11, 0.37], iron)
    for (let i = 0; i < 6; i++) mesh.box([x + (i - 2.5) * 0.116, 0.192, z + 0.07], [0.027, 0.031, 0.31], iron)
    mesh.tube([x - 0.33, 0.26, z + 0.12], [x + 0.29, 0.30, z + 0.20], 0.067, 0.054, 10, walnut)
    mesh.tube([x - 0.25, 0.27, z + 0.22], [x + 0.22, 0.34, z - 0.012], 0.058, 0.051, 10, [0.26, 0.15, 0.095])
    mesh.tube([x - 0.26, 0.23, z - 0.024], [x + 0.26, 0.25, z - 0.065], 0.059, 0.04, 10, tint(walnut, 0.72))
    for (let i = 0; i < 25; i++) {
      const coal = [x + (random() - 0.5) * 0.63, 0.207 + random() * 0.04, z - 0.07 + random() * 0.27]
      mesh.ball(coal, 0.016 + random() * 0.019, [1, 0.32 + random() * 0.23, 0.096], 0.76, 6, 3)
    }
    for (let i = 0; i < 9; i++) {
      const bx = x + (i - 4) * 0.055
      const bz = z + 0.008 + random() * 0.17
      const h = 0.19 + random() * 0.25 + (4 - Math.abs(i - 4)) * 0.026
      const bend = (random() - 0.5) * 0.14
      const base = [bx, 0.27, bz]
      const middle = [bx + bend * 0.27, 0.27 + h * 0.42, bz + 0.011]
      const upper = [bx + bend * 0.68, 0.27 + h * 0.73, bz - 0.01]
      const apex = [bx + bend, 0.27 + h, bz - 0.047]
      const width = 0.031 + random() * 0.046
      flames.tube(base, middle, width * 0.84, width, 7, [1, 0.71, 0.27], 0.97)
      flames.tube(middle, upper, width, width * 0.52, 7, [1, 0.47, 0.12], 0.91)
      flames.tube(upper, apex, width * 0.52, 0, 7, [1, 0.24, 0.068], 0.78)
    }
    glow.push(x, 0.39, z + 0.25, 1, 0.45, 0.17)
    glow.push(x - 0.11, 0.32, z + 0.24, 0.98, 0.48, 0.19)
    glow.push(x + 0.12, 0.31, z + 0.24, 1, 0.44, 0.15)
    return { mesh, flames, glow, fireLight: [x, 0.47, z + 0.36] }
  }

  return { snow, cabin }
})
