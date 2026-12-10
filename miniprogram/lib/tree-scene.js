(function (factory) {
  if (typeof module === 'object') module.exports = factory(require('./geometry'), require('./settings'))
  else window.ChristmasScene = factory(window.ChristmasGeometry, window.ChristmasSettings)
})(function (geometry, settings) {
  const { add, sub, scale, dot, cross, unit } = geometry
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
  const vertex = `
    attribute vec3 position;
    attribute vec3 normal;
    attribute vec3 color;
    attribute float emission;
    uniform mat4 camera;
    uniform float flash;
    uniform float clock;
    uniform float flame;
    uniform float cover;
    uniform mediump float spread;
    uniform float indoor;
    uniform vec3 fireLight;
    varying vec3 lit;
    varying float reveal;
    varying vec2 terrain;
    void main() {
      vec3 p = position;
      float height = max(0.0, p.y - 0.26);
      p.x += flame * height * (0.10 * sin(clock * 6.8 + p.x * 14.0) + 0.06 * sin(clock * 11.0 + p.z * 26.0));
      p.y += flame * height * (0.13 * sin(clock * 9.6 + p.x * 23.0) + 0.09 * cos(clock * 15.2 + p.z * 20.0));
      if (spread >= 0.0) {
        float radius = clamp(length(p.xz) / 2.40, 0.0, 1.0);
        p.y += (0.065 + 0.046 * sin(p.x * 2.5 + p.z * 1.4) * cos(p.z * 2.17)) * spread * (1.0 - radius * radius);
      }
      reveal = cover < 0.0 ? 1.0 : smoothstep(emission - 0.065, emission + 0.11, cover);
      p.y -= (1.0 - reveal) * 0.06;
      vec3 n = normalize(normal);
      float key = max(dot(n, normalize(vec3(-0.54, 0.82, 0.44))), 0.0);
      float rim = max(dot(n, normalize(vec3(0.5, 0.45, -0.83))), 0.0);
      float bounce = max(n.y, 0.0) * 0.11;
      vec3 shaded = color * (0.38 + key * 0.56 + rim * 0.20 + bounce);
      vec3 fromFire = fireLight - p;
      float fireFacing = 0.33 + 0.67 * max(0.0, dot(n, normalize(fromFire)));
      float fireStrength = indoor * fireFacing * (0.96 + 0.13 * sin(clock * 10.3))
        / (0.9 + 4.5 * dot(fromFire, fromFire));
      shaded += color * vec3(1.0, 0.56, 0.28) * fireStrength;
      float light = cover < 0.0 ? emission : 0.0;
      lit = mix(shaded, color, light) + color * (0.055 + light * 0.55) * flash;
      terrain = position.xz;
      gl_Position = camera * vec4(p, 1.0);
    }
  `
  const fragment = `
    precision mediump float;
    uniform mediump float spread;
    varying vec3 lit;
    varying float reveal;
    varying vec2 terrain;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(23.17, 39.31))) * 849.79);
    }
    float noise(vec2 p) {
      vec2 cell = floor(p);
      vec2 t = fract(p);
      t = t * t * (3.0 - 2.0 * t);
      return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), t.x),
        mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), t.x), t.y);
    }
    void main() {
      float amount = reveal;
      vec3 color = lit;
      if (spread >= 0.0) {
        float grain = noise(terrain * 5.7);
        float layer = 0.05 + noise(terrain * 1.65 + grain * 0.38) * 0.52 + grain * 0.13
          + smoothstep(1.65, 2.47, length(terrain)) * 0.20;
        amount *= smoothstep(layer - 0.05, layer + 0.15, spread);
        color *= 0.94 + 0.08 * grain;
      }
      if (amount < 0.015) discard;
      gl_FragColor = vec4(color, amount);
    }
  `
  const glowVertex = `
    attribute vec3 position;
    attribute vec3 color;
    uniform mat4 camera;
    uniform float size;
    varying vec3 tint;
    void main() {
      gl_Position = camera * vec4(position, 1.0);
      gl_PointSize = clamp(size / gl_Position.w, 6.0, 45.0);
      gl_Position.z -= 0.018;
      tint = color;
    }
  `
  const glowFragment = `
    precision mediump float;
    uniform float flash;
    uniform float strength;
    varying vec3 tint;
    void main() {
      float d = dot(gl_PointCoord - 0.5, gl_PointCoord - 0.5) * 4.0;
      float alpha = pow(max(1.0 - d, 0.0), 3.1) * (strength + flash * 0.31);
      gl_FragColor = vec4(tint, alpha);
    }
  `
  const flakeVertex = `
    attribute vec3 origin;
    attribute vec2 variation;
    uniform mat4 camera;
    uniform float clock;
    uniform float size;
    varying float strength;
    void main() {
      float phase = fract(origin.y - clock * (0.115 + variation.x * 0.035));
      vec3 p = vec3(origin.x + sin(clock * 0.77 + origin.y * 25.0) * 0.39,
        -0.12 + phase * 7.3,
        origin.z + cos(clock * 0.63 + origin.y * 36.0) * 0.25);
      gl_Position = camera * vec4(p, 1.0);
      gl_PointSize = clamp(variation.x * size / gl_Position.w, 1.1, 8.0);
      float fade = smoothstep(0.0, 0.12, phase) * (1.0 - smoothstep(0.91, 1.0, phase));
      strength = fade * (variation.y + 0.34);
    }
  `
  const flakeFragment = `
    precision mediump float;
    varying float strength;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float alpha = (1.0 - smoothstep(0.07, 0.48, d)) * strength;
      gl_FragColor = vec4(0.91, 0.98, 1.0, alpha);
    }
  `
  const branchVertex = `
    attribute vec3 position;
    uniform mat4 camera;
    uniform float size;
    void main() {
      gl_Position = camera * vec4(position, 1.0);
      gl_PointSize = size;
    }
  `
  const branchFragment = `
    precision mediump float;
    uniform float clock;
    void main() {
      vec2 p = gl_PointCoord - vec2(0.5);
      float r = length(p);
      float pulse = 0.5 + 0.5 * sin(clock * 4.5);
      float border = 1.0 - smoothstep(0.326, 0.355, r);
      float core = 1.0 - smoothstep(0.248, 0.275, r);
      float diamond = 1.0 - smoothstep(0.157, 0.194, abs(p.x) + abs(p.y));
      float halo = (1.0 - smoothstep(0.363, 0.497, r)) * (0.19 + pulse * 0.28);
      vec3 ink = vec3(0.47, 0.96, 0.93);
      vec3 color = mix(ink, vec3(0.02, 0.15, 0.16), core);
      color = mix(color, vec3(0.88, 1.0, 0.98), diamond);
      gl_FragColor = vec4(color, max(halo, border));
    }
  `

  function multiply(a, b) {
    return Float32Array.from({ length: 16 }, (_, i) => {
      const row = i % 4
      const col = i - row
      return a[row] * b[col] + a[row + 4] * b[col + 1] + a[row + 8] * b[col + 2] + a[row + 12] * b[col + 3]
    })
  }

  function perspective(fov, aspect) {
    const n = 0.08
    const f = 42
    const g = 1 / Math.tan(fov / 2)
    return [g / aspect, 0, 0, 0, 0, g, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]
  }

  function lookAt(eye, target) {
    const back = unit(sub(eye, target))
    const right = unit(cross([0, 1, 0], back))
    const up = cross(back, right)
    return [right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0,
      -dot(right, eye), -dot(up, eye), -dot(back, eye), 1]
  }

  function compile(gl, type, code) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader)
      gl.deleteShader(shader)
      throw new Error(message)
    }
    return shader
  }

  function link(gl, vs, fs, attributes, uniforms) {
    const program = gl.createProgram()
    const shaders = [compile(gl, gl.VERTEX_SHADER, vs), compile(gl, gl.FRAGMENT_SHADER, fs)]
    for (const shader of shaders) gl.attachShader(program, shader)
    gl.linkProgram(program)
    for (const shader of shaders) gl.deleteShader(shader)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
    const fields = {}
    for (const key of attributes) fields[key] = gl.getAttribLocation(program, key)
    for (const key of uniforms) fields[key] = gl.getUniformLocation(program, key)
    return { program, ...fields }
  }

  function project(matrix, point, width, height) {
    const [x, y, z] = point
    const w = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15]
    if (w <= 0) return null
    return [
      (1 + (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) / w) * width / 2,
      (1 - (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) / w) * height / 2
    ]
  }

  function create(canvas, schedule, cancel) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, depth: true })
    if (!gl) throw new Error('WebGL unavailable')
    const solid = link(gl, vertex, fragment, ['position', 'normal', 'color', 'emission'],
      ['camera', 'flash', 'clock', 'flame', 'cover', 'spread', 'indoor', 'fireLight'])
    const glowProgram = link(gl, glowVertex, glowFragment, ['position', 'color'], ['camera', 'size', 'flash', 'strength'])
    const flakeProgram = link(gl, flakeVertex, flakeFragment, ['origin', 'variation'], ['camera', 'clock', 'size'])
    const branchProgram = link(gl, branchVertex, branchFragment, ['position'], ['camera', 'clock', 'size'])
    const spruce = geometry.spruce()
    const snow = settings.snow(spruce.snowClusters)
    const cabin = settings.cabin()
    const buffers = new Map()
    const occupy = new Map()
    let viewWidth = 1
    let viewHeight = 1
    let yaw = 0.44
    let pitch = 0.085
    let zoom = 1
    let eye
    let matrix
    let frame
    let revealUntil = 0
    let hidden = false
    let closed = false
    let dirty = true
    let lastFrame = 0
    let sceneSeconds = 0
    let snowSeconds = 0
    let theme = { background: 'snow', lights: 'gold', top: 'star', bare: false }
    let picking = false

    function buffer(name, values, stride) {
      const old = buffers.get(name)
      if (old) gl.deleteBuffer(old.id)
      const id = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, id)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW)
      buffers.set(name, { id, count: values.length / stride })
    }

    buffer('tree', spruce.mesh.data, 10)
    spruce.mesh.data.length = 0
    buffer('snowFloor', geometry.outdoorFloor().data, 10)
    buffer('cabin', cabin.mesh.data, 10)
    buffer('flame', cabin.flames.data, 10)
    buffer('hearthGlow', cabin.glow, 6)
    buffer('snowBlanket', geometry.outdoorFloor(true).data, 10)
    buffer('snowBranches', snow.branches.data, 10)
    buffer('flakes', snow.flakes, 5)
    const guideBuffer = gl.createBuffer()
    buffer('star', geometry.topper(false).data, 10)
    buffer('snowflake', geometry.topper(true).data, 10)
    for (const name of ['gold', 'color']) {
      const lights = geometry.lights(name === 'color')
      buffer(name, lights.mesh.data, 10)
      buffer(name + 'Glow', lights.glow, 6)
    }

    function updateMarks() {
      buffer('cards', geometry.greetingCards(spruce.anchors, occupy).data, 10)
      invalidate()
    }

    function invalidate(redraw = true) {
      dirty = dirty || redraw
      if (!closed && !hidden && frame == null) frame = schedule(draw)
    }

    function attribute(location, size, stride, start) {
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * 4, start * 4)
    }

    function foregroundAnchors(empty) {
      if (!matrix) return []
      const visible = []
      for (const anchor of spruce.anchors) {
        if (empty === occupy.has(anchor.id)) continue
        const outward = [anchor.position[0], 0, anchor.position[2]]
        const facing = dot(unit(outward), unit(sub(eye, anchor.position)))
        if (facing < 0) continue
        const screen = project(matrix, anchor.position, viewWidth, viewHeight)
        if (!screen || screen[0] < 14 || screen[1] < 14 || screen[0] > viewWidth - 14 || screen[1] > viewHeight - 52) continue
        visible.push({ anchor, screen, facing })
      }
      if (!empty) return visible
      visible.sort((a, b) => b.facing - a.facing)
      const spaced = []
      for (const guide of visible) {
        const [x, y] = guide.screen
        if (spaced.every(({ screen }) => Math.hypot(x - screen[0], y - screen[1]) >= 38)) spaced.push(guide)
      }
      return spaced
    }

    function drawBatch(name, { cover = -1, flame = 0, spread = -1 } = {}) {
      const batch = buffers.get(name)
      if (!batch.count) return
      gl.uniform1f(solid.cover, cover)
      gl.uniform1f(solid.flame, flame)
      gl.uniform1f(solid.spread, spread)
      gl.bindBuffer(gl.ARRAY_BUFFER, batch.id)
      attribute(solid.position, 3, 10, 0)
      attribute(solid.normal, 3, 10, 3)
      attribute(solid.color, 3, 10, 6)
      attribute(solid.emission, 1, 10, 9)
      gl.drawArrays(gl.TRIANGLES, 0, batch.count)
    }

    function alpha() {
      gl.enable(gl.BLEND)
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    }

    function drawGlow(name, size, strength, flash) {
      const bloom = buffers.get(name)
      gl.useProgram(glowProgram.program)
      gl.bindBuffer(gl.ARRAY_BUFFER, bloom.id)
      attribute(glowProgram.position, 3, 6, 0)
      attribute(glowProgram.color, 3, 6, 3)
      gl.uniformMatrix4fv(glowProgram.camera, false, matrix)
      gl.uniform1f(glowProgram.size, size)
      gl.uniform1f(glowProgram.strength, strength)
      gl.uniform1f(glowProgram.flash, flash)
      gl.enable(gl.BLEND)
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.drawArrays(gl.POINTS, 0, bloom.count)
    }

    function drawFlakes() {
      const flakes = buffers.get('flakes')
      gl.useProgram(flakeProgram.program)
      gl.bindBuffer(gl.ARRAY_BUFFER, flakes.id)
      attribute(flakeProgram.origin, 3, 5, 0)
      attribute(flakeProgram.variation, 2, 5, 3)
      gl.uniformMatrix4fv(flakeProgram.camera, false, matrix)
      gl.uniform1f(flakeProgram.size, canvas.height * 0.038)
      gl.uniform1f(flakeProgram.clock, snowSeconds)
      alpha()
      gl.drawArrays(gl.POINTS, 0, flakes.count)
    }

    function drawBranchGuides() {
      const guides = foregroundAnchors(true)
      if (!guides.length) return
      const positions = []
      for (const { anchor } of guides) positions.push(...anchor.position)
      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(branchProgram.program)
      gl.bindBuffer(gl.ARRAY_BUFFER, guideBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.DYNAMIC_DRAW)
      attribute(branchProgram.position, 3, 3, 0)
      gl.uniformMatrix4fv(branchProgram.camera, false, matrix)
      gl.uniform1f(branchProgram.size, 38 * canvas.width / viewWidth)
      gl.uniform1f(branchProgram.clock, sceneSeconds)
      alpha()
      gl.drawArrays(gl.POINTS, 0, guides.length)
    }

    function draw() {
      frame = null
      if (closed || hidden) return
      const now = Date.now()
      if (!dirty && now - lastFrame < 30) {
        invalidate(false)
        return
      }
      dirty = false
      const elapsed = lastFrame ? Math.min(0.4, (now - lastFrame) / 1000) : 0
      lastFrame = now
      sceneSeconds += elapsed
      const isWarm = theme.background === 'fire'
      const snowing = !isWarm && !theme.bare
      if (snowing) snowSeconds += elapsed
      const aspect = viewWidth / viewHeight
      const fit = Math.max(9.95, (isWarm ? 9.1 : 7.8) / Math.max(0.58, Math.min(aspect, 1.36)))
      const target = [isWarm ? -0.55 : 0, 2.43, 0]
      const distance = fit * zoom
      eye = add(target, [Math.sin(yaw) * Math.cos(pitch) * distance, Math.sin(pitch) * distance,
        Math.cos(yaw) * Math.cos(pitch) * distance])
      matrix = multiply(perspective(Math.PI * 0.212, aspect), lookAt(eye, target))
      const flash = Math.max(0, (revealUntil - now) / 1800)
      const accumulation = 1 - Math.exp(-snowSeconds / 15)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.enable(gl.DEPTH_TEST)
      gl.depthMask(true)
      gl.disable(gl.BLEND)
      gl.useProgram(solid.program)
      gl.uniformMatrix4fv(solid.camera, false, matrix)
      gl.uniform1f(solid.flash, flash)
      gl.uniform1f(solid.clock, sceneSeconds)
      gl.uniform1f(solid.indoor, isWarm ? 1 : 0)
      gl.uniform3fv(solid.fireLight, cabin.fireLight)
      drawBatch(isWarm ? 'cabin' : 'snowFloor')
      drawBatch('tree')
      if (isWarm) drawBatch('flame', { flame: 1 })
      if (!theme.bare) {
        drawBatch(theme.lights)
        drawBatch(theme.top)
        drawBatch('cards')
      }
      if (snowing) {
        alpha()
        drawBatch('snowBlanket', { spread: accumulation })
        drawBatch('snowBranches', { cover: accumulation })
      }
      gl.depthMask(false)
      if (!theme.bare) {
        drawGlow(theme.lights + 'Glow', canvas.height * 0.21, picking ? 0.08 : 0.23, flash)
      }
      if (isWarm) drawGlow('hearthGlow', canvas.height * 0.79, 0.26 + 0.05 * Math.sin(sceneSeconds * 8), 0)
      if (snowing) drawFlakes()
      if (picking) drawBranchGuides()
      gl.depthMask(true)
      if (flash || snowing || isWarm || picking) invalidate(false)
    }

    updateMarks()
    return {
      capacity: spruce.anchors.length,
      resize(width, height, ratio) {
        viewWidth = Math.max(1, width)
        viewHeight = Math.max(1, height)
        const density = clamp(ratio || 1, 1, 1.65)
        const pixelWidth = Math.round(viewWidth * density)
        const pixelHeight = Math.round(viewHeight * density)
        if (canvas.width !== pixelWidth) canvas.width = pixelWidth
        if (canvas.height !== pixelHeight) canvas.height = pixelHeight
        invalidate()
      },
      rotate(dx, dy) {
        yaw = (yaw - dx * 0.009) % (2 * Math.PI)
        pitch = clamp(pitch + dy * 0.005, -0.30, 0.58)
        invalidate()
      },
      dolly(factor) {
        if (!Number.isFinite(factor) || factor <= 0) return
        zoom = clamp(zoom / factor, 0.56, 1.48)
        invalidate()
      },
      dress(options) {
        theme = { ...theme, ...options }
        picking = false
        invalidate()
      },
      select(active) {
        picking = active
        if (picking) {
          theme.bare = false
          zoom = Math.max(zoom, 0.86)
        }
        invalidate()
      },
      replaceCards(cards) {
        occupy.clear()
        for (const card of cards) occupy.set(card.anchor, card.style)
        updateMarks()
      },
      pick(x, y) {
        if (!matrix || theme.bare) return null
        let nearest
        let distance = 25
        for (const { anchor, screen } of foregroundAnchors(picking)) {
          const delta = Math.hypot(x - screen[0], y - screen[1])
          if (delta < distance) {
            distance = delta
            nearest = anchor.id
          }
        }
        return nearest || null
      },
      flash() {
        revealUntil = Date.now() + 1800
        invalidate()
      },
      pause() {
        hidden = true
        if (frame != null) cancel(frame)
        frame = null
        lastFrame = 0
      },
      resume() {
        hidden = false
        invalidate()
      },
      destroy() {
        this.pause()
        closed = true
        for (const item of buffers.values()) gl.deleteBuffer(item.id)
        gl.deleteBuffer(guideBuffer)
        for (const item of [solid, glowProgram, flakeProgram, branchProgram]) gl.deleteProgram(item.program)
        buffers.clear()
      }
    }
  }

  function gestures(scene, tap) {
    let last = []
    let start
    let dragged = false
    return (points, canceled = false) => {
      if (points.length === 0) {
        if (start && !dragged && !canceled && last.length === 1) tap(last[0].x, last[0].y)
        start = null
        last = []
        return
      }
      if (!start) {
        start = points[0]
        dragged = false
      }
      if (points.length >= 2) {
        dragged = true
        if (last.length >= 2) {
          const distance = pair => Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y)
          scene.dolly(distance(points) / distance(last))
        }
      } else if (last.length === 1) {
        if (!dragged) dragged = Math.hypot(points[0].x - start.x, points[0].y - start.y) > 5
        if (dragged) scene.rotate(points[0].x - last[0].x, points[0].y - last[0].y)
      }
      last = points
    }
  }

  return { create, gestures }
})
