// Carregamento de texturas fotorrealistas 2026 (nanobanana) + renderizador metálico PBR-shaded de edifícios, veículos e Ornitópteros

const Assets = {
  sandImg: null,
  rockImg: null,
  spiceImg: null,
  concreteImg: null,
  sandPattern: null,
  rockPattern: null,
  spicePattern: null,
  concretePattern: null,
  loaded: false,
  load(onReady) {
    const list = [
      ['sandImg', 'assets/sand_tex.jpg'],
      ['rockImg', 'assets/rock_tex.jpg'],
      ['spiceImg', 'assets/spice_tex.jpg'],
      ['concreteImg', 'assets/concrete_tex.jpg'],
    ];
    let count = 0;
    const done = () => {
      count++;
      if (count >= list.length) {
        this.loaded = true;
        if (onReady) onReady();
      }
    };
    for (const [key, src] of list) {
      const img = new Image();
      img.onload = done;
      img.onerror = done;
      img.src = src;
      this[key] = img;
    }
  },
  ensurePatterns(ctx) {
    if (!this.sandPattern && this.sandImg?.complete && this.sandImg.naturalWidth > 0) {
      this.sandPattern = ctx.createPattern(this.sandImg, 'repeat');
    }
    if (!this.rockPattern && this.rockImg?.complete && this.rockImg.naturalWidth > 0) {
      this.rockPattern = ctx.createPattern(this.rockImg, 'repeat');
    }
    if (!this.spicePattern && this.spiceImg?.complete && this.spiceImg.naturalWidth > 0) {
      this.spicePattern = ctx.createPattern(this.spiceImg, 'repeat');
    }
    if (!this.concretePattern && this.concreteImg?.complete && this.concreteImg.naturalWidth > 0) {
      this.concretePattern = ctx.createPattern(this.concreteImg, 'repeat');
    }
  },
};

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMetallicPlate(ctx, x, y, w, h, r = 4, c1 = '#676158', c2 = '#2e2a25') {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, c1);
  g.addColorStop(0.5, '#47423c');
  g.addColorStop(1, c2);
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHazardStripes(ctx, x, y, w, h) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#1b1815';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#d99a26';
  for (let i = -h; i < w + h; i += 8) {
    ctx.beginPath();
    ctx.moveTo(x + i, y + h);
    ctx.lineTo(x + i + 4, y + h);
    ctx.lineTo(x + i + 4 + h, y);
    ctx.lineTo(x + i + h, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawGlow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawBuildingSprite(ctx, type, x, y, wPx, hPx, houseColor, houseDark, time = 0, isIcon = false, turretAngle = -Math.PI / 2) {
  ctx.save();
  ctx.translate(x, y);

  if (type === 'concrete') {
    if (Assets.concretePattern && !isIcon) {
      ctx.fillStyle = Assets.concretePattern;
      ctx.fillRect(0, 0, wPx, hPx);
    } else {
      drawMetallicPlate(ctx, 1, 1, wPx - 2, hPx - 2, 2, '#69645e', '#47433e');
    }
    ctx.strokeStyle = 'rgba(25,22,18,0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, wPx - 1, hPx - 1);
    ctx.restore();
    return;
  }

  // Sombra solar realista projetada (sol vindo do canto superior esquerdo)
  if (!isIcon) {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 6, 3, 0.52)';
    ctx.filter = 'blur(3px)';
    roundRectPath(ctx, 6, 8, wPx - 2, hPx - 2, 6);
    ctx.fill();
    ctx.restore();
  }

  // Base blindada chanfrada
  drawMetallicPlate(ctx, 2, 2, wPx - 4, hPx - 4, 5, '#59534b', '#26221e');
  // Moldura interna escura (AO)
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, 2, 2, wPx - 4, hPx - 4, 5);
  ctx.stroke();

  if (type === 'conyard') {
    // Plataforma industrial elevada
    drawMetallicPlate(ctx, 7, 7, wPx - 14, hPx - 14, 4, '#6d665c', '#36312b');
    // Faixas de segurança na doca
    drawHazardStripes(ctx, wPx * 0.1, hPx * 0.78, wPx * 0.45, hPx * 0.1);
    // Módulo de comando pintado da Casa
    drawMetallicPlate(ctx, 10, 10, wPx * 0.42, hPx * 0.34, 3, houseColor, houseDark);
    // Heliponto / Reator central
    const cx = wPx * 0.72;
    const cy = hPx * 0.68;
    ctx.fillStyle = '#1c1916';
    ctx.beginPath();
    ctx.arc(cx, cy, wPx * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d49a2a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawGlow(ctx, cx, cy, wPx * 0.18, 'rgba(255, 185, 70, 0.35)');
    // Guindaste hidráulico articulado
    const swing = Math.sin(time * 1.1) * 0.18;
    ctx.save();
    ctx.translate(wPx * 0.25, hPx * 0.68);
    ctx.rotate(swing);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = Math.max(3, wPx * 0.065);
    ctx.beginPath();
    ctx.moveTo(3, 4);
    ctx.lineTo(wPx * 0.48 + 3, -hPx * 0.42 + 4);
    ctx.stroke();
    ctx.strokeStyle = '#e8ab3a';
    ctx.lineWidth = Math.max(2.5, wPx * 0.055);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(wPx * 0.48, -hPx * 0.42);
    ctx.stroke();
    ctx.fillStyle = '#332e29';
    ctx.beginPath();
    ctx.arc(0, 0, wPx * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (type === 'windtrap') {
    drawMetallicPlate(ctx, 6, 6, wPx - 12, hPx - 12, 4, '#3c3833', '#1e1b18');
    const pulse = 0.6 + 0.4 * Math.sin(time * 4.2);
    [0.32, 0.68].forEach((rx) => {
      const cx = wPx * rx;
      const cy = hPx * 0.54;
      const r = wPx * 0.19;
      ctx.fillStyle = '#12181c';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      drawGlow(ctx, cx, cy, r * 1.15, `rgba(70, 210, 255, ${0.55 * pulse})`);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * 6.5);
      ctx.strokeStyle = 'rgba(210, 245, 255, 0.85)';
      ctx.lineWidth = 2;
      for (let a = 0; a < 3; a++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(r * 0.85, 0);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = '#7b746a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });
    drawMetallicPlate(ctx, 6, 6, wPx - 12, Math.max(6, hPx * 0.14), 2, houseColor, houseDark);
  } else if (type === 'refinery') {
    drawMetallicPlate(ctx, 5, 5, wPx - 10, hPx - 10, 4, '#5a5248', '#2a2520');
    // Dois silos de processamento de Melange com brilho térmico
    [0.32, 0.68].forEach((ry) => {
      const sx = wPx * 0.24;
      const sy = hPx * ry;
      const sr = Math.min(wPx, hPx) * 0.18;
      const sg = ctx.createRadialGradient(sx - sr * 0.3, sy - sr * 0.3, 1, sx, sy, sr);
      sg.addColorStop(0, '#ff9d3b');
      sg.addColorStop(0.55, '#b84c14');
      sg.addColorStop(1, '#3b1b0a');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#241a14';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    // Baia blindada de descarga de Colheitadeira / Carryall
    ctx.fillStyle = '#1b1815';
    roundRectPath(ctx, wPx * 0.46, hPx * 0.16, wPx * 0.46, hPx * 0.68, 3);
    ctx.fill();
    drawHazardStripes(ctx, wPx * 0.46, hPx * 0.16, wPx * 0.46, 5);
    drawHazardStripes(ctx, wPx * 0.46, hPx * 0.84 - 5, wPx * 0.46, 5);
    // Luzes guia pulsantes na pista
    const beacon = 0.4 + 0.6 * Math.abs(Math.sin(time * 4));
    drawGlow(ctx, wPx * 0.88, hPx * 0.3, 7, `rgba(255, 190, 50, ${beacon})`);
    drawGlow(ctx, wPx * 0.88, hPx * 0.7, 7, `rgba(255, 190, 50, ${beacon})`);
    drawMetallicPlate(ctx, 5, hPx - 10, wPx * 0.4, 5, 1, houseColor, houseDark);
  } else if (type === 'silo') {
    drawMetallicPlate(ctx, 5, 5, wPx - 10, hPx - 10, 4, '#4d463e', '#24201c');
    const r = wPx * 0.16;
    [
      [0.32, 0.34],
      [0.68, 0.34],
      [0.32, 0.68],
      [0.68, 0.68],
    ].forEach(([rx, ry]) => {
      const cx = wPx * rx;
      const cy = hPx * ry;
      const g = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, r);
      g.addColorStop(0, '#ffa847');
      g.addColorStop(0.65, '#a84914');
      g.addColorStop(1, '#2b160a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1f1b18';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    drawMetallicPlate(ctx, wPx * 0.44, 5, wPx * 0.12, hPx - 10, 2, houseColor, houseDark);
  } else if (type === 'barracks') {
    drawMetallicPlate(ctx, 5, 5, wPx - 10, hPx - 10, 4, '#60584e', '#2c2722');
    // Teto blindado com nervuras
    drawMetallicPlate(ctx, 8, 8, wPx - 16, hPx * 0.4, 3, houseColor, houseDark);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(8 + (wPx - 16) * (i / 4), 8);
      ctx.lineTo(8 + (wPx - 16) * (i / 4), 8 + hPx * 0.4);
      ctx.stroke();
    }
    // Pátio de saída
    ctx.fillStyle = '#1d1a17';
    roundRectPath(ctx, wPx * 0.22, hPx * 0.56, wPx * 0.56, hPx * 0.32, 2);
    ctx.fill();
    drawHazardStripes(ctx, wPx * 0.22, hPx * 0.84, wPx * 0.56, 4);
  } else if (type === 'light_factory' || type === 'heavy_factory') {
    drawMetallicPlate(ctx, 5, 5, wPx - 10, hPx - 10, 4, '#595249', '#25211d');
    ctx.fillStyle = '#1a1714';
    roundRectPath(ctx, wPx * 0.18, hPx * 0.22, wPx * 0.64, hPx * 0.56, 3);
    ctx.fill();
    drawMetallicPlate(ctx, 6, 6, wPx - 12, Math.max(7, hPx * 0.15), 2, houseColor, houseDark);
    drawHazardStripes(ctx, wPx * 0.2, hPx * 0.74, wPx * 0.6, 5);
    // Faíscas/brilho interno de solda
    const weld = 0.2 + 0.5 * Math.pow(Math.sin(time * 9), 4);
    drawGlow(ctx, wPx * 0.5, hPx * 0.48, wPx * 0.2, `rgba(110, 210, 255, ${weld})`);
  } else if (type === 'radar') {
    drawMetallicPlate(ctx, 6, 6, wPx - 12, hPx - 12, 4, '#524c44', '#26221e');
    ctx.save();
    ctx.translate(wPx / 2, hPx / 2);
    ctx.rotate(time * 2.1);
    if (!isIcon) {
      const sweep = ctx.createRadialGradient(0, 0, 2, 0, 0, wPx * 0.46);
      sweep.addColorStop(0, 'rgba(72, 255, 160, 0.32)');
      sweep.addColorStop(1, 'rgba(72, 255, 160, 0)');
      ctx.fillStyle = sweep;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, wPx * 0.46, -0.45, 0.45);
      ctx.closePath();
      ctx.fill();
    }
    const dg = ctx.createLinearGradient(-wPx * 0.25, -wPx * 0.25, wPx * 0.25, wPx * 0.25);
    dg.addColorStop(0, '#d7e0e8');
    dg.addColorStop(1, '#5d6872');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(0, 0, wPx * 0.28, -0.75, 0.75);
    ctx.lineTo(0, 0);
    ctx.fill();
    ctx.strokeStyle = houseColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(wPx * 0.32, 0);
    ctx.stroke();
    ctx.restore();
  } else if (type === 'repair') {
    drawMetallicPlate(ctx, 5, 5, wPx - 10, hPx - 10, 4, '#524b42', '#26221e');
    ctx.fillStyle = '#1e1b18';
    roundRectPath(ctx, wPx * 0.16, hPx * 0.16, wPx * 0.68, hPx * 0.68, 3);
    ctx.fill();
    ctx.fillStyle = '#f0b63a';
    ctx.fillRect(wPx * 0.44, hPx * 0.26, wPx * 0.12, hPx * 0.48);
    ctx.fillRect(wPx * 0.26, hPx * 0.44, wPx * 0.48, hPx * 0.12);
    drawGlow(ctx, wPx * 0.5, hPx * 0.5, wPx * 0.34, 'rgba(60, 220, 140, 0.22)');
  } else if (type === 'turret' || type === 'rocket_turret') {
    drawMetallicPlate(ctx, 4, 4, wPx - 8, hPx - 8, 6, '#4a443d', '#221e1a');
    ctx.save();
    ctx.translate(wPx / 2, hPx / 2);
    ctx.rotate(turretAngle);
    const tg = ctx.createRadialGradient(-3, -3, 1, 0, 0, wPx * 0.34);
    tg.addColorStop(0, houseColor);
    tg.addColorStop(1, houseDark);
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(0, 0, wPx * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#151210';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (type === 'rocket_turret') {
      ctx.fillStyle = '#2d2926';
      ctx.fillRect(-wPx * 0.12, -wPx * 0.22, wPx * 0.48, wPx * 0.44);
      ctx.fillStyle = '#ff6a33';
      ctx.fillRect(wPx * 0.28, -wPx * 0.15, wPx * 0.12, wPx * 0.1);
      ctx.fillRect(wPx * 0.28, wPx * 0.05, wPx * 0.12, wPx * 0.1);
    } else {
      ctx.fillStyle = '#c9d2da';
      ctx.fillRect(0, -wPx * 0.08, wPx * 0.48, wPx * 0.16);
      ctx.fillStyle = '#1c1a18';
      ctx.fillRect(wPx * 0.4, -wPx * 0.1, wPx * 0.09, wPx * 0.2);
    }
    ctx.restore();
  } else if (type === 'palace') {
    drawMetallicPlate(ctx, 4, 4, wPx - 8, hPx - 8, 6, houseDark, '#1a1614');
    drawMetallicPlate(ctx, 10, 10, wPx - 20, hPx - 20, 5, '#736a5e', '#36302a');
    const pg = ctx.createRadialGradient(wPx * 0.45, hPx * 0.45, 2, wPx * 0.5, hPx * 0.5, wPx * 0.28);
    pg.addColorStop(0, '#ffe399');
    pg.addColorStop(0.35, houseColor);
    pg.addColorStop(1, houseDark);
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(wPx / 2, hPx / 2, wPx * 0.27, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawGlow(ctx, wPx / 2, hPx / 2, wPx * 0.35, 'rgba(255, 200, 80, 0.25)');
  }

  ctx.restore();
}

function drawUnitSprite(ctx, type, x, y, angle, turretAngle, houseColor, houseDark, size = 30, carryRatio = 0, recoil = 0) {
  ctx.save();
  ctx.translate(x, y);

  if (type === 'infantry' || type === 'trooper' || type === 'fremen_unit' || type === 'saboteur_unit') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(2, 3, size * 0.26, size * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(angle);
    // Mochila tática
    ctx.fillStyle = '#2d2926';
    roundRectPath(ctx, -size * 0.28, -size * 0.16, size * 0.16, size * 0.32, 2);
    ctx.fill();
    // Capacete / Armadura
    const ig = ctx.createRadialGradient(-2, -2, 1, 0, 0, size * 0.25);
    ig.addColorStop(0, type === 'fremen_unit' ? '#f0c46c' : type === 'saboteur_unit' ? '#526b58' : houseColor);
    ig.addColorStop(1, type === 'fremen_unit' ? '#70511d' : '#181614');
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.24, 0, Math.PI * 2);
    ctx.fill();
    // Rifle / Lança-foguete
    ctx.fillStyle = type === 'trooper' ? '#d96b27' : '#cfd8e0';
    ctx.fillRect(2, -1.6, size * 0.38, 3.2);
    ctx.restore();
    return;
  }

  // Sombra solar do chassi
  ctx.save();
  ctx.translate(3, 4);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(10, 6, 3, 0.45)';
  const sw = type === 'harvester' ? size * 1.12 : type === 'devastator' ? size * 1.14 : size * 0.96;
  const sh = type === 'harvester' ? size * 0.82 : type === 'devastator' ? size * 0.9 : size * 0.74;
  roundRectPath(ctx, -sw * 0.5, -sh * 0.5, sw, sh, 4);
  ctx.fill();
  ctx.restore();

  // Chassi do veículo
  ctx.save();
  ctx.rotate(angle);

  if (type === 'trike' || type === 'quad') {
    const w = size * 0.8;
    const h = type === 'quad' ? size * 0.6 : size * 0.48;
    // Rodas off-road
    ctx.fillStyle = '#181615';
    roundRectPath(ctx, -w * 0.48, -h * 0.58, w * 0.34, h * 0.22, 2); ctx.fill();
    roundRectPath(ctx, w * 0.14, -h * 0.58, w * 0.34, h * 0.22, 2); ctx.fill();
    roundRectPath(ctx, -w * 0.48, h * 0.36, w * 0.34, h * 0.22, 2); ctx.fill();
    roundRectPath(ctx, w * 0.14, h * 0.36, w * 0.34, h * 0.22, 2); ctx.fill();
    drawMetallicPlate(ctx, -w * 0.44, -h * 0.42, w * 0.88, h * 0.84, 4, houseColor, houseDark);
    ctx.fillStyle = '#1f2c36';
    ctx.fillRect(w * 0.05, -h * 0.25, w * 0.2, h * 0.5);
    ctx.fillStyle = '#dce4ec';
    ctx.fillRect(w * 0.22, -2, w * 0.36, 4);
    ctx.restore();
    ctx.restore();
    return;
  }

  if (type === 'harvester') {
    const w = size * 1.1;
    const h = size * 0.8;
    // Esteiras pesadas detalhadas
    ctx.fillStyle = '#191715';
    roundRectPath(ctx, -w * 0.48, -h * 0.54, w * 0.9, h * 0.2, 2); ctx.fill();
    roundRectPath(ctx, -w * 0.48, h * 0.34, w * 0.9, h * 0.2, 2); ctx.fill();
    // Chassi industrial blindado
    drawMetallicPlate(ctx, -w * 0.46, -h * 0.4, w * 0.86, h * 0.8, 4, '#b88332', '#523813');
    drawMetallicPlate(ctx, -w * 0.44, -h * 0.36, w * 0.24, h * 0.72, 2, houseColor, houseDark);
    // Compartimento de Especiaria translúcido com brilho
    ctx.fillStyle = '#1f1914';
    roundRectPath(ctx, -w * 0.15, -h * 0.28, w * 0.46, h * 0.56, 2);
    ctx.fill();
    if (carryRatio > 0.02) {
      const cg = ctx.createLinearGradient(-w * 0.13, 0, w * 0.3, 0);
      cg.addColorStop(0, '#ff6a00');
      cg.addColorStop(1, '#ffba3b');
      ctx.fillStyle = cg;
      ctx.fillRect(-w * 0.13, -h * 0.24, w * 0.42 * carryRatio, h * 0.48);
    }
    // Escavadeira frontal metálica
    drawMetallicPlate(ctx, w * 0.36, -h * 0.42, w * 0.16, h * 0.84, 2, '#9ca6b0', '#485058');
    // Faróis frontais
    drawGlow(ctx, w * 0.48, -h * 0.22, 6, 'rgba(255, 240, 180, 0.65)');
    drawGlow(ctx, w * 0.48, h * 0.22, 6, 'rgba(255, 240, 180, 0.65)');
    ctx.restore();
    ctx.restore();
    return;
  }

  // Tanques de combate modernos
  const w = type === 'devastator' ? size * 1.12 : size * 0.94;
  const h = type === 'devastator' ? size * 0.88 : size * 0.72;
  // Esteiras blindadas
  ctx.fillStyle = '#181614';
  roundRectPath(ctx, -w * 0.49, -h * 0.54, w * 0.98, h * 0.2, 2); ctx.fill();
  roundRectPath(ctx, -w * 0.49, h * 0.34, w * 0.98, h * 0.2, 2); ctx.fill();
  // Casco com gradiente metálico e grade traseira de motor
  drawMetallicPlate(ctx, -w * 0.44, -h * 0.4, w * 0.88, h * 0.8, 4, houseColor, houseDark);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(-w * 0.38, -h * 0.28, w * 0.18, h * 0.56);
  ctx.restore();

  // Torre giratória independente com recuo do canhão
  ctx.save();
  ctx.rotate(turretAngle);
  const rc = recoil * 4.5;
  if (type === 'missile_tank') {
    drawMetallicPlate(ctx, -size * 0.24, -size * 0.24, size * 0.44, size * 0.48, 3, '#4a4540', '#24201c');
    ctx.fillStyle = '#e85d28';
    ctx.fillRect(-size * 0.12 - rc * 0.4, -size * 0.17, size * 0.36, size * 0.12);
    ctx.fillRect(-size * 0.12 - rc * 0.4, size * 0.05, size * 0.36, size * 0.12);
  } else if (type === 'sonic_tank') {
    drawMetallicPlate(ctx, -size * 0.24, -size * 0.22, size * 0.42, size * 0.44, 6, '#3b6ca8', '#172d4a');
    ctx.strokeStyle = '#8ce3ff';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(size * 0.18, 0, size * 0.2, -0.85, 0.85);
    ctx.stroke();
    drawGlow(ctx, size * 0.24, 0, 10, 'rgba(110, 225, 255, 0.55)');
  } else if (type === 'devastator') {
    drawMetallicPlate(ctx, -size * 0.28, -size * 0.28, size * 0.54, size * 0.56, 4, '#7a1c14', '#2b0906');
    ctx.fillStyle = '#ff9a3b';
    ctx.fillRect(size * 0.14 - rc, -size * 0.16, size * 0.46, 4.5);
    ctx.fillRect(size * 0.14 - rc, size * 0.16 - 4.5, size * 0.46, 4.5);
    drawGlow(ctx, -size * 0.1, 0, 8, 'rgba(255, 110, 40, 0.45)');
  } else if (type === 'deviator') {
    drawMetallicPlate(ctx, -size * 0.22, -size * 0.22, size * 0.42, size * 0.44, 6, '#23783d', '#0f361b');
    ctx.fillStyle = '#8aff73';
    ctx.fillRect(0 - rc, -2.8, size * 0.48, 5.6);
    drawGlow(ctx, size * 0.38, 0, 8, 'rgba(115, 255, 100, 0.45)');
  } else if (type === 'siege_tank') {
    drawMetallicPlate(ctx, -size * 0.26, -size * 0.24, size * 0.5, size * 0.48, 5, '#59534b', '#26221e');
    ctx.fillStyle = '#cfd8e0';
    ctx.fillRect(0 - rc, -4.5, size * 0.54, 3.2);
    ctx.fillRect(0 - rc, 1.3, size * 0.54, 3.2);
  } else {
    drawMetallicPlate(ctx, -size * 0.22, -size * 0.2, size * 0.42, size * 0.4, 5, '#59534b', '#26221e');
    ctx.fillStyle = '#d4dde6';
    ctx.fillRect(0 - rc, -2.2, size * 0.5, 4.4);
    ctx.fillStyle = '#1b1815';
    ctx.fillRect(size * 0.42 - rc, -3.2, 4, 6.4);
  }
  ctx.restore();
  ctx.restore();
}

function drawCarryallSprite(ctx, x, y, angle, houseColor, houseDark, time, carrying) {
  ctx.save();
  // Sombra projetada no solo abaixo da aeronave
  ctx.save();
  ctx.translate(x + 22, y + 28);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Corpo do Ornitóptero Pesado Carryall
  ctx.translate(x, y);
  ctx.rotate(angle);

  // 4 asas articuladas batendo em alta frequência (blur de movimento)
  const flap = Math.sin(time * 42) * 0.22;
  ctx.strokeStyle = 'rgba(220, 232, 240, 0.55)';
  ctx.lineWidth = 4;
  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.rotate(side * (0.35 + flap));
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(-10, side * 32);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(side * (-0.15 - flap));
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-18, side * 26);
    ctx.stroke();
    ctx.restore();
  });

  // Fuselagem metálica
  drawMetallicPlate(ctx, -20, -9, 40, 18, 6, houseColor, houseDark);
  // Cockpit de vidro escuro
  ctx.fillStyle = '#0d1b26';
  ctx.beginPath();
  ctx.ellipse(11, 0, 7, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Propulsores traseiros com chama azul-âmbar
  drawGlow(ctx, -22, -4, 8, 'rgba(255, 170, 60, 0.7)');
  drawGlow(ctx, -22, 4, 8, 'rgba(255, 170, 60, 0.7)');

  // Indicador de carga acoplada
  if (carrying) {
    ctx.strokeStyle = '#ffbe47';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-12, -12, 24, 24);
  }
  ctx.restore();
}

function createIconCanvas(kind, id, house) {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d');
  if (kind === 'building') {
    drawBuildingSprite(ctx, id, 4, 4, 40, 40, house.color, house.colorDark, 0, true);
  } else {
    drawUnitSprite(ctx, id, 24, 24, -Math.PI / 4, -Math.PI / 4, house.color, house.colorDark, 30, 0.65);
  }
  return c;
}
