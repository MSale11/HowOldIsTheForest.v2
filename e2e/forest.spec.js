import { expect, test } from '@playwright/test';

async function startGame(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.__FOREST_GAME__));
  const layout = await page.evaluate(() => {
    const screen = getComputedStyle(document.getElementById('start-screen'));
    const card = document.querySelector('.start-card').getBoundingClientRect();
    return {
      justify: screen.justifyContent,
      centerDelta: Math.abs((card.left + card.right) / 2 - window.innerWidth / 2),
      titleSize: Number.parseFloat(getComputedStyle(document.querySelector('.start-card h1')).fontSize),
      leadSize: Number.parseFloat(getComputedStyle(document.querySelector('.start-lead')).fontSize)
    };
  });
  expect(layout.justify).toBe('center');
  expect(layout.centerDelta).toBeLessThan(2);
  expect(layout.titleSize).toBeGreaterThanOrEqual(60);
  expect(layout.leadSize).toBeGreaterThanOrEqual(18);
  await page.screenshot({ path: '/tmp/forest-start.png' });
  await page.click('#start-button');
  await page.waitForFunction(() => window.__FOREST_GAME__.started);
  await page.waitForTimeout(400);
  return errors;
}

async function fellTree(page, treeId) {
  return page.evaluate((id) => {
    const game = window.__FOREST_GAME__;
    game.mode = 'third';
    game.ui.showPause(false);
    const tree = game.trees.find((item) => item.id === id);
    const view = game.world.treeViews.get(id);
    game.player.position.set(view.basePosition.x + 2, view.basePosition.y, view.basePosition.z + 2);
    game.startFelling(tree);
    if (game.felling) game.felling.lean = null;
    let guard = 0;
    while (game.felling && guard < 10) {
      game.felling.position = game.felling.zoneStart + game.felling.zoneWidth / 2;
      game.hitSaw();
      guard += 1;
    }
    const falling = game.fallings.find((item) => item.tree.id === id);
    if (falling) {
      falling.angle = Math.PI / 2;
      game.updateFallings(0.016);
    }
    return { status: tree.status, hits: guard };
  }, treeId);
}

test('starts the 3D world without browser errors', async ({ page }) => {
  const errors = await startGame(page);
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#start-screen')).toBeHidden();
  await expect(page.locator('#world')).toBeVisible();
  const info = await page.evaluate(() => ({
    trees: window.__FOREST_GAME__.trees.length,
    species: new Set(window.__FOREST_GAME__.trees.map((tree) => tree.species)).size,
    meshes: window.__FOREST_GAME__.world.renderer.info.render.calls,
    assetFailures: window.__FOREST_GAME__.assets.failures,
    modelAssets: window.__FOREST_GAME__.assets.models.size,
    treeAssets: [...window.__FOREST_GAME__.world.treeViews.values()].filter((view) => view.assetModel).length,
    stumpAssets: [...window.__FOREST_GAME__.world.treeViews.values()].filter((view) => view.stumpModel).length,
    textureAssets: window.__FOREST_GAME__.assets.textures.size
  }));
  expect(info.trees).toBeGreaterThan(45);
  expect(info.species).toBe(4);
  expect(info.meshes).toBeGreaterThan(20);
  expect(info.assetFailures).toEqual([]);
  expect(info.modelAssets).toBe(41);
  expect(info.treeAssets).toBe(info.trees);
  expect(info.stumpAssets).toBe(info.trees);
  expect(info.textureAssets).toBe(20);
  const beforeMove = await page.evaluate(() => window.__FOREST_GAME__.player.position.toArray());
  await page.keyboard.down('w');
  await page.waitForFunction((before) => {
    const position = window.__FOREST_GAME__.player.position;
    return Math.hypot(position.x - before[0], position.z - before[2]) > 0.25;
  }, beforeMove, { timeout: 8000 });
  await page.keyboard.up('w');
  const afterMove = await page.evaluate(() => window.__FOREST_GAME__.player.position.toArray());
  expect(Math.hypot(afterMove[0] - beforeMove[0], afterMove[2] - beforeMove[2])).toBeGreaterThan(0.1);
  await page.waitForTimeout(300);
  const right = await page.evaluate(() => {
    const forward = window.__FOREST_GAME__.player.getForward();
    return { x: -forward.z, z: forward.x };
  });
  const beforeRight = await page.evaluate(() => window.__FOREST_GAME__.player.position.toArray());
  await page.keyboard.down('d');
  await page.waitForFunction(({ before, direction }) => {
    const position = window.__FOREST_GAME__.player.position;
    return (position.x - before[0]) * direction.x + (position.z - before[2]) * direction.z > 0.25;
  }, { before: beforeRight, direction: right }, { timeout: 8000 });
  await page.keyboard.up('d');
  await page.waitForTimeout(300);
  const afterRight = await page.evaluate(() => window.__FOREST_GAME__.player.position.toArray());
  const rightDot = (afterRight[0] - beforeRight[0]) * right.x + (afterRight[2] - beforeRight[2]) * right.z;
  expect(rightDot).toBeGreaterThan(0.1);
  const beforeLeft = afterRight;
  await page.keyboard.down('a');
  await page.waitForFunction(({ before, direction }) => {
    const position = window.__FOREST_GAME__.player.position;
    return (position.x - before[0]) * direction.x + (position.z - before[2]) * direction.z < -0.25;
  }, { before: beforeLeft, direction: right }, { timeout: 8000 });
  await page.keyboard.up('a');
  await page.waitForTimeout(300);
  const afterLeft = await page.evaluate(() => window.__FOREST_GAME__.player.position.toArray());
  const leftDot = (afterLeft[0] - beforeLeft[0]) * right.x + (afterLeft[2] - beforeLeft[2]) * right.z;
  expect(leftDot).toBeLessThan(-0.1);
  await page.screenshot({ path: '/tmp/forest-game.png' });
  expect(errors).toEqual([]);
});

test('keeps the start menu usable at laptop height', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.__FOREST_GAME__));
  const layout = await page.evaluate(() => {
    const button = document.getElementById('start-button').getBoundingClientRect();
    const card = document.querySelector('.start-card');
    return {
      buttonTop: button.top,
      buttonBottom: button.bottom,
      viewportHeight: window.innerHeight,
      cardClientHeight: card.clientHeight,
      cardScrollHeight: card.scrollHeight
    };
  });
  await page.screenshot({ path: '/tmp/forest-start-720.png' });
  expect(layout.buttonTop).toBeGreaterThanOrEqual(0);
  expect(layout.buttonBottom).toBeLessThanOrEqual(layout.viewportHeight);
  expect(layout.cardScrollHeight).toBeLessThanOrEqual(layout.cardClientHeight + 1);
});

test('plays felling, block decision, capsule delivery and payout', async ({ page }) => {
  const errors = await startGame(page);
  const felled = await fellTree(page, 'tree-1');
  expect(felled.status).toBe('felled');
  await page.evaluate(() => {
    const game = window.__FOREST_GAME__;
    const tree = game.trees.find((item) => item.id === 'tree-1');
    game.scanTree(tree);
    game.openDecision(tree);
  });
  await expect(page.locator('#decision-screen')).toBeVisible();
  await page.click('#block-button');
  const prepared = await page.evaluate(() => {
    const game = window.__FOREST_GAME__;
    const tree = game.trees.find((item) => item.id === 'tree-1');
    return { decision: tree.decision, cargo: Boolean(tree.cargo), credits: game.state.credits };
  });
  expect(prepared.decision).toBe('block');
  expect(prepared.cargo).toBe(true);
  await page.evaluate(() => {
    const game = window.__FOREST_GAME__;
    const tree = game.trees.find((item) => item.id === 'tree-1');
    game.mode = 'third';
    game.deliverCargo(tree);
    game.toggleTerminal();
  });
  await expect(page.locator('#terminal')).toBeVisible();
  await expect(page.locator('.manifest-item')).toHaveCount(1);
  await page.screenshot({ path: '/tmp/forest-terminal.png' });
  await page.click('#launch-button');
  const launched = await page.evaluate(() => ({
    launches: window.__FOREST_GAME__.state.launchCount,
    capsule: window.__FOREST_GAME__.state.capsule.length,
    credits: window.__FOREST_GAME__.state.credits,
    botanik: window.__FOREST_GAME__.state.botanik
  }));
  expect(launched.launches).toBe(1);
  expect(launched.capsule).toBe(0);
  expect(launched.credits).toBeGreaterThan(prepared.credits);
  expect(launched.botanik).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('marks ring anomalies and grows the planet chronicle', async ({ page }) => {
  const errors = await startGame(page);
  await fellTree(page, 'tree-3');
  await page.evaluate(() => {
    const game = window.__FOREST_GAME__;
    const tree = game.trees.find((item) => item.id === 'tree-3');
    game.state.ringCounter = true;
    game.mode = 'third';
    game.enterAnalysis(tree);
  });
  await page.waitForTimeout(350);
  await page.screenshot({ path: '/tmp/forest-analysis.png' });
  const target = await page.evaluate(() => {
    const game = window.__FOREST_GAME__;
    const tree = game.trees.find((item) => item.id === 'tree-3');
    const anomaly = tree.anomalies[0];
    const view = game.world.treeViews.get(tree.id);
    const radius = tree.radius;
    const point = game.player.position.clone().set(Math.cos(anomaly.angle) * anomaly.radius * radius, Math.sin(anomaly.angle) * anomaly.radius * radius, 0);
    view.crossSection.localToWorld(point);
    point.project(game.world.camera);
    return { id: anomaly.id, x: (point.x + 1) * window.innerWidth / 2, y: (1 - point.y) * window.innerHeight / 2 };
  });
  await page.mouse.move(target.x, target.y);
  await page.waitForTimeout(120);
  const hovered = await page.evaluate(() => window.__FOREST_GAME__.hoverAnomaly?.id);
  expect(hovered).toBe(target.id);
  await page.mouse.click(target.x, target.y);
  const marked = await page.evaluate(() => {
    const game = window.__FOREST_GAME__;
    const tree = game.trees.find((item) => item.id === 'tree-3');
    tree.ringsCounted = tree.age;
    for (const anomaly of tree.anomalies) {
      game.hoverAnomaly = anomaly;
      game.handleAnalysisClick();
    }
    const result = { mode: game.mode, marked: tree.anomalies.filter((item) => item.marked).length };
    game.exitAnalysis(false);
    game.openDecision(tree);
    return result;
  });
  expect(marked.mode).toBe('analysis');
  expect(marked.marked).toBe(3);
  await page.click('#block-button');
  const chronicle = await page.evaluate(() => {
    const game = window.__FOREST_GAME__;
    const tree = game.trees.find((item) => item.id === 'tree-3');
    game.mode = 'third';
    game.deliverCargo(tree);
    game.launchCapsule();
    return { finds: game.state.finds.map((find) => find.era), chronology: game.state.chronology };
  });
  expect(chronicle.finds).toEqual(expect.arrayContaining(['kahlschlag', 'stille', 'katastrophen', 'du']));
  expect(chronicle.chronology).toBe(4);
  expect(errors).toEqual([]);
});

test('builds, rotates, unlocks and dismantles logistics segments', async ({ page }) => {
  const errors = await startGame(page);
  const built = await page.evaluate(() => {
    const game = window.__FOREST_GAME__;
    game.mode = 'third';
    game.state.credits = 200;
    game.toggleBuild();
    game.updateBuild();
    const valid = game.buildSnapshot.valid;
    game.placeSegment();
    game.updateBuild();
    const continuationError = Math.hypot(game.buildSnapshot.start.x - game.segments[0].end.x, game.buildSnapshot.start.z - game.segments[0].end.z);
    const first = { count: game.segments.length, type: game.segments[0]?.type, credits: game.state.credits, valid, continuationError };
    game.selectBuild('cable');
    const lockedType = game.buildType;
    game.state.cableKit = true;
    game.selectBuild('cable');
    game.rotateBuild();
    game.updateBuild();
    game.placeSegment();
    const count = game.segments.length;
    const types = game.segments.map((segment) => segment.type);
    const assetNames = [];
    game.world.scene.traverse((object) => {
      if (object.userData.assetName) assetNames.push(object.userData.assetName);
    });
    return { first, lockedType, count, types, assetNames };
  });
  expect(built.first.valid).toBe(true);
  expect(built.first.count).toBe(1);
  expect(built.first.type).toBe('chute');
  expect(built.first.credits).toBe(188);
  expect(built.first.continuationError).toBe(0);
  expect(built.lockedType).toBe('chute');
  expect(built.count).toBe(2);
  expect(built.types).toEqual(['chute', 'cable']);
  expect(built.assetNames).toEqual(expect.arrayContaining(['rutsche_segment', 'seilbahn_anker', 'seilbahn_kafig']));
  await page.waitForTimeout(300);
  await page.screenshot({ path: '/tmp/forest-logistics.png' });
  const dismantled = await page.evaluate(() => {
    const game = window.__FOREST_GAME__;
    game.dismantleSegment();
    return { afterDismantle: game.segments.length, creditsAfterDismantle: game.state.credits };
  });
  expect(dismantled.afterDismantle).toBe(1);
  expect(dismantled.creditsAfterDismantle).toBe(165);
  expect(errors).toEqual([]);
});

test('moves cargo across connected chutes into the capsule', async ({ page }) => {
  const errors = await startGame(page);
  await fellTree(page, 'tree-1');
  const transported = await page.evaluate(async () => {
    const game = window.__FOREST_GAME__;
    const { createCargo } = await import('/src/domain/economy.js');
    const tree = game.trees.find((item) => item.id === 'tree-1');
    tree.decision = 'block';
    tree.cargo = createCargo(tree, 'block');
    game.world.applyDecision(tree, 'block');
    const makeSegment = (id, startZ, endZ) => {
      const start = game.player.position.clone().set(0, game.world.terrain.heightAt(0, startZ) + 0.25, startZ);
      const end = game.player.position.clone().set(0, game.world.terrain.heightAt(0, endZ) + 0.25, endZ);
      return { id, type: 'chute', start, end };
    };
    game.segments = [makeSegment('test-a', 8, 2), makeSegment('test-b', 2, -4)];
    for (const segment of game.segments) game.world.addSegment(segment);
    const start = game.world.getTransportPosition(game.segments[0], 0);
    game.world.setCargoTransform(tree, start);
    game.updateCargoPhysics(0.016);
    const attached = Boolean(tree.transport);
    let guard = 0;
    while (!tree.delivered && guard < 400) {
      game.updateCargoPhysics(0.05);
      guard += 1;
    }
    return { attached, delivered: tree.delivered, capsule: game.state.capsule.length, guard };
  });
  expect(transported.attached).toBe(true);
  expect(transported.delivered).toBe(true);
  expect(transported.capsule).toBe(1);
  expect(transported.guard).toBeLessThan(400);
  expect(errors).toEqual([]);
});
