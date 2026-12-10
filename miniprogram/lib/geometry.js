(function (factory) {
  if (typeof module === 'object') module.exports = factory()
  else window.ChristmasGeometry = factory()
})(function () {
  const tau = Math.PI * 2
  const add = (a, b) => a.map((value, index) => value + b[index])
  const sub = (a, b) => a.map((value, index) => value - b[index])
  const scale = (v, amount) => v.map(value => value * amount)
  const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0)
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ]
  const unit = v => scale(v, 1 / (Math.hypot(...v) || 1))
  const mix = (a, b, t) => add(a, scale(sub(b, a), t))
  const tint = (rgb, amount) => rgb.map(value => Math.min(1, value * amount))

  function randomSeed(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
  }

  class Mesh {
    constructor() {
      this.data = []
    }

    triangle(a, b, c, color, emit = 0, normal = unit(cross(sub(b, a), sub(c, a)))) {
      this.data.push(...a, ...normal, ...color, emit, ...b, ...normal, ...color, emit,
        ...c, ...normal, ...color, emit)
    }

    quad(a, b, c, d, color, emit = 0) {
      this.triangle(a, b, c, color, emit)
      this.triangle(a, c, d, color, emit)
    }

    tube(start, end, base, tip, sides, color, emit = 0) {
      const axis = unit(sub(end, start))
      const u = unit(cross(Math.abs(axis[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0], axis))
      const v = cross(axis, u)
      for (let i = 0; i < sides; i++) {
        const angle = i * tau / sides
        const next = (i + 1) * tau / sides
        const p = add(scale(u, Math.cos(angle)), scale(v, Math.sin(angle)))
        const q = add(scale(u, Math.cos(next)), scale(v, Math.sin(next)))
        const a = add(start, scale(p, base))
        const b = add(start, scale(q, base))
        if (tip === 0) this.triangle(a, b, end, color, emit)
        else this.quad(a, b, add(end, scale(q, tip)), add(end, scale(p, tip)), color, emit)
      }
    }

    disc(center, radius, sides, color) {
      for (let i = 0; i < sides; i++) {
        const a = i * tau / sides
        const b = (i + 1) * tau / sides
        this.triangle(center, add(center, [Math.cos(b) * radius, 0, Math.sin(b) * radius]),
          add(center, [Math.cos(a) * radius, 0, Math.sin(a) * radius]), color)
      }
    }

    ball(center, radius, color, emit = 0, sides = 8, bands = 5) {
      const point = (x, y) => {
        const phi = Math.PI * y / bands
        const theta = x * tau / sides
        return add(center, [radius * Math.sin(phi) * Math.cos(theta), radius * Math.cos(phi),
          radius * Math.sin(phi) * Math.sin(theta)])
      }
      for (let y = 0; y < bands; y++) {
        for (let x = 0; x < sides; x++) {
          const a = point(x, y)
          const b = point(x, y + 1)
          const c = point(x + 1, y + 1)
          const d = point(x + 1, y)
          if (y < bands - 1) this.triangle(a, c, b, color, emit)
          if (y > 0) this.triangle(a, d, c, color, emit)
        }
      }
    }

    box(center, size, color, angle = 0, emit = 0) {
      const [x, y, z] = scale(size, 0.5)
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      const p = (a, b, depth) => add(center, [a * c + depth * s, b, -a * s + depth * c])
      this.quad(p(-x, -y, z), p(x, -y, z), p(x, y, z), p(-x, y, z), color, emit)
      this.quad(p(x, -y, -z), p(-x, -y, -z), p(-x, y, -z), p(x, y, -z), tint(color, 0.82), emit)
      this.quad(p(-x, y, z), p(x, y, z), p(x, y, -z), p(-x, y, -z), tint(color, 1.12), emit)
      this.quad(p(-x, -y, -z), p(x, -y, -z), p(x, -y, z), p(-x, -y, z), tint(color, 0.7), emit)
      this.quad(p(x, -y, z), p(x, -y, -z), p(x, y, -z), p(x, y, z), tint(color, 0.86), emit)
      this.quad(p(-x, -y, -z), p(-x, -y, z), p(-x, y, z), p(-x, y, -z), tint(color, 0.9), emit)
    }
  }

  const groundY = -0.12
  const tipY = 4.72
  const radial = (angle, distance, y) => [Math.cos(angle) * distance, y, Math.sin(angle) * distance]
  const canopy = t => 0.15 + 1.64 * Math.pow(1 - t, 0.86)
  const branchCount = tier => Math.round(9 - 5 * tier / 19)
  const hasAnchor = (tier, index) => (tier === 3 || tier === 7 || tier === 11) && index % 2 === 0
  const anchorId = (tier, index) => 'branch-' + tier + '-' + index

  function anchorIds() {
    const ids = []
    for (const tier of [3, 7, 11]) {
      for (let index = 0; index <= branchCount(tier); index++) {
        if (hasAnchor(tier, index)) ids.push(anchorId(tier, index))
      }
    }
    return ids
  }

  function spruce() {
    const mesh = new Mesh()
    const anchors = []
    const snowClusters = []
    const random = randomSeed(9026)
    const snowRandom = randomSeed(87166)
    const bark = [0.30, 0.19, 0.12]
    const greens = [[0.13, 0.34, 0.235], [0.16, 0.42, 0.28], [0.23, 0.49, 0.31], [0.33, 0.55, 0.36]]
    mesh.tube([0, groundY, 0], [0, 0.83, 0], 0.153, 0.1, 12, bark)
    mesh.tube([0, 0.83, 0], [0, 3.05, 0], 0.10, 0.043, 10, tint(bark, 0.94))
    mesh.tube([0, 3.05, 0], [0, tipY, 0], 0.043, 0.014, 9, tint(bark, 0.81))

    for (let tier = 0; tier < 20; tier++) {
      const t = tier / 19
      const y = 0.78 + t * 3.89
      const count = branchCount(tier)
      for (let index = 0; index < count + 1; index++) {
        const angle = tier * 2.39996 + index * tau / count + (random() - 0.5) * 0.33
        const reach = canopy(t) * (0.83 + random() * 0.25)
        const start = radial(angle, 0.035, y + (random() - 0.5) * 0.11)
        const joint = radial(angle, reach * 0.49, y - reach * 0.105)
        const end = radial(angle, reach, y + reach * (random() * 0.13 - 0.04))
        const patch = tier < 18 && reach > 0.25 && snowRandom() < 0.54
        const patchStart = 0.19 + snowRandom() * 0.34
        const patchEnd = Math.min(0.97, patchStart + 0.28 + snowRandom() * 0.38)
        const snowSupport = []
        const branchRadius = 0.009 + reach * 0.016
        mesh.tube(start, joint, branchRadius, branchRadius * 0.58, 5, tint(bark, 0.76))
        mesh.tube(joint, end, branchRadius * 0.58, 0.003, 5, tint(bark, 0.84))
        const forward = unit(sub(end, start))
        const side = [-Math.sin(angle), 0, Math.cos(angle)]
        for (let twig = 0; twig < 10; twig++) {
          const step = 0.16 + twig * 0.084
          const along = step < 0.49 ? mix(start, joint, step / 0.49) : mix(joint, end, (step - 0.49) / 0.51)
          for (const sign of [-1, 1]) {
            const spread = Math.min(0.42, reach * 0.45) * (1.1 - step * 0.73) * (0.65 + random() * 0.64)
            const direction = unit(add(scale(side, sign * 0.73), add(scale(forward, 0.73), [0, random() * 0.35 - 0.14, 0])))
            const branchTip = add(along, scale(direction, spread))
            const green = greens[Math.floor(random() * (step < 0.54 ? 3 : 4))]
            mesh.tube(along, branchTip, 0.008, 0.002, 3, tint(green, 0.72))
            const sideways = unit(cross([0, 1, 0], direction))
            for (let needle = 1; needle <= 5; needle++) {
              const root = mix(along, branchTip, needle / 5.5)
              for (let blade = 0; blade < 4; blade++) {
                const bend = blade * tau / 4 + random() * 0.65
                const length = (0.044 + random() * 0.091) * (0.74 + Math.min(reach, 1) * 0.39)
                const outward = add(scale(sideways, Math.cos(bend)), [0, Math.sin(bend), 0])
                const point = add(root, scale(unit(add(direction, scale(outward, 1.05))), length))
                mesh.tube(root, point, 0.007 + random() * 0.004, 0, 3, tint(green, 0.83 + random() * 0.41))
                if (patch && step > patchStart && step < patchEnd && outward[1] > 0.36) {
                  snowSupport.push(mix(root, point, 0.78))
                }
              }
            }
          }
        }
        if (snowSupport.length > 14) snowClusters.push({ angle, reach, points: snowSupport })
        if (hasAnchor(tier, index)) {
          const [x, branchY, z] = end
          anchors.push({ id: anchorId(tier, index), mount: end,
            position: [x * 1.035, branchY - 0.19, z * 1.035], angle: Math.atan2(x, z) })
        }
      }
    }
    return { mesh, anchors, snowClusters }
  }

  function lights(multicolor) {
    const mesh = new Mesh()
    const glow = []
    const palette = [[1, 0.49, 0.39], [0.45, 0.81, 1], [0.70, 1, 0.60], [1, 0.78, 0.37]]
    let previous
    for (let index = 0; index <= 225; index++) {
      const t = index / 225
      const angle = t * tau * 5.2 + 0.2
      const width = canopy(t * 0.88) + 0.03 + Math.sin(angle * 1.73) * 0.045
      const point = radial(angle, width, 0.98 + 3.31 * t + Math.sin(angle * 2.03) * 0.052)
      if (previous) mesh.tube(previous, point, 0.013, 0.013, 5, [0.25, 0.32, 0.18])
      if (index % 3 === 0) {
        const color = multicolor ? palette[(index / 3) % palette.length] : [1, 0.77, 0.40]
        const base = add(point, radial(angle, 0.017, -0.017))
        const end = add(base, radial(angle, 0.037, -0.014))
        mesh.tube(point, base, 0.027, 0.027, 7, [0.48, 0.36, 0.21])
        mesh.ball(end, 0.036 + (1 - t) * 0.011, color, 0.84)
        glow.push(...end, ...color)
      }
      previous = point
    }
    return { mesh, glow }
  }

  function topper(snow) {
    const mesh = new Mesh()
    const bronze = [0.60, 0.37, 0.15]
    const gold = [0.94, 0.72, 0.36]
    const ice = [0.68, 0.85, 0.95]
    const center = [0, tipY + 0.39, 0]
    const color = snow ? ice : gold
    mesh.tube([0, tipY - 0.12, 0], [0, tipY + 0.115, 0], 0.06, 0.043, 10, snow ? ice : bronze)
    if (snow) {
      mesh.ball(center, 0.085, ice, 0.09)
      for (let index = 0; index < 6; index++) {
        const angle = index * tau / 6 + Math.PI / 2
        const direction = [Math.cos(angle), Math.sin(angle), 0]
        mesh.tube(center, add(center, scale(direction, 0.36)), 0.031, 0.018, 7, ice, 0.09)
        for (const sign of [-1, 1]) {
          const a = add(center, scale(direction, 0.21))
          const b = add(center, [Math.cos(angle + sign * 0.3) * 0.34, Math.sin(angle + sign * 0.3) * 0.34, 0])
          mesh.tube(a, b, 0.024, 0.012, 6, ice, 0.09)
        }
      }
    } else {
      const point = (index, depth) => {
        const angle = Math.PI / 2 + index * tau / 10
        const length = index % 2 === 0 ? 0.39 : 0.174
        return add(center, [Math.cos(angle) * length, Math.sin(angle) * length, depth])
      }
      for (let index = 0; index < 10; index++) {
        const a = point(index, 0.052)
        const b = point(index + 1, 0.052)
        const c = point(index, -0.052)
        const d = point(index + 1, -0.052)
        mesh.triangle(add(center, [0, 0, 0.14]), a, b, tint(color, index % 2 === 0 ? 1.06 : 0.85), 0.12)
        mesh.triangle(add(center, [0, 0, -0.14]), d, c, tint(color, 0.91), 0.07)
        mesh.quad(b, a, c, d, bronze, 0.05)
      }
    }
    return mesh
  }

  function outdoorFloor(snow = false) {
    const mesh = new Mesh()
    const sectors = 72
    const rings = 9
    const field = (row, sector) => {
      const angle = tau * sector / sectors
      const r = row / rings
      const boundary = 2.34 + 0.12 * Math.sin(angle * 3 + 0.42) + 0.08 * Math.cos(angle * 5 - 0.78)
      const x = Math.cos(angle) * boundary * r
      const z = Math.sin(angle) * boundary * r
      const waves = (Math.sin(x * 1.6 + z * 1.22) + Math.cos(z * 1.92 - x * 0.57)) * 0.036
      const lip = Math.max(0, (r - 0.77) / 0.23)
      const height = groundY + Math.min(r * 2, 1) * waves - lip * lip * 0.12 + (snow ? 0.014 : 0)
      return [x, height, z]
    }
    const topColor = snow ? [0.88, 0.92, 0.94] : [0.32, 0.42, 0.43]
    for (let row = 0; row < rings; row++) {
      for (let sector = 0; sector < sectors; sector++) {
        const inner = field(row, sector)
        const innerNext = field(row, sector + 1)
        const outer = field(row + 1, sector)
        const outerNext = field(row + 1, sector + 1)
        const contact = 1 - 0.28 * Math.exp(-0.9 * (row + 0.4))
        const edge = 1 - 0.09 * Math.pow(row / rings, 5)
        const color = tint(topColor, contact * edge)
        if (row === 0) mesh.triangle(inner, outerNext, outer, color)
        else mesh.quad(inner, innerNext, outerNext, outer, color)
        if (!snow && row === rings - 1) {
          const below = p => [p[0] * 0.96, groundY - 0.21, p[2] * 0.96]
          mesh.quad(outer, outerNext, below(outerNext), below(outer), tint(color, 0.76))
        }
      }
    }
    return mesh
  }

  function greetingCards(anchors, occupied) {
    const mesh = new Mesh()
    const cardColors = [[0.72, 0.28, 0.23], [0.81, 0.61, 0.33], [0.51, 0.72, 0.80]]
    for (const anchor of anchors) {
      if (occupied.has(anchor.id)) {
        const [x, y, z] = anchor.position
        const outside = [Math.sin(anchor.angle), 0, Math.cos(anchor.angle)]
        const color = cardColors[occupied.get(anchor.id)] || cardColors[1]
        mesh.tube(anchor.mount, [x, y + 0.146, z], 0.010, 0.010, 5, [0.73, 0.58, 0.31])
        mesh.box(anchor.position, [0.29, 0.29, 0.027], color, anchor.angle)
        mesh.box(add(anchor.position, scale(outside, 0.02)), [0.224, 0.215, 0.012], tint(color, 1.19), anchor.angle)
        mesh.ball(add(anchor.position, add(scale(outside, 0.033), [0, 0.014, 0])), 0.034, [0.95, 0.74, 0.40], 0.08)
      }
    }
    return mesh
  }

  return { add, sub, scale, dot, cross, unit, tint, Mesh, randomSeed, groundY,
    spruce, anchorIds, lights, topper, outdoorFloor, greetingCards }
})
