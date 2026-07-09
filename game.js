(function () {
  'use strict';

  function createWindowCatGame(options) {
  options = options || {};

  var wxApi = options.wxApi || (typeof wx !== 'undefined' ? wx : createWxFallback());
  var resolveWechatIdentity = options.resolveWechatIdentity || null;
  var canvas = options.canvas || (wxApi.createCanvas ? wxApi.createCanvas() : createWxFallback().createCanvas());
  var ctx = canvas.getContext('2d');
  var externalInput = !!options.externalInput;
  var raf = typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame
    : function (fn) { return setTimeout(function () { fn(Date.now()); }, 16); };

  var STORAGE = {
    best: 'windowCat.bestScore',
    bestEasy: 'windowCat.bestScore.easy',
    bestMedium: 'windowCat.bestScore.medium',
    board: 'windowCat.weeklyBoard',
    boardEasy: 'windowCat.weeklyBoard.easy',
    boardMedium: 'windowCat.weeklyBoard.medium',
    week: 'windowCat.weekKey',
    weekEasy: 'windowCat.weekKey.easy',
    weekMedium: 'windowCat.weekKey.medium',
    egg: 'windowCat.humanEggUnlocked',
    stats: 'windowCat.stats',
    collection: 'windowCat.collection',
    player: 'windowCat.player'
  };

  var VIEW = { w: 375, h: 667, dpr: 1, safeTop: 88 };
  var screen = 'home';
  var lastFrame = Date.now();
  var touchStart = null;
  var draggingCat = false;
  var buttons = [];
  var particles = [];
  var weatherBits = [];
  var resultQuote = '';
  var sounds = {};
  var currentDifficulty = 'easy';
  var boardDifficulty = 'easy';
  var player = readStorage(STORAGE.player, null);
  var CAT_RADIUS = 25;

  var DIFFICULTY = {
    easy: { key: 'easy', label: '简易', hint: '危险物品会泛红提示' },
    medium: { key: 'medium', label: '中等', hint: '危险物品不再泛红' }
  };

  var state = null;
  var cat = null;

  var ITEM_TYPES = {
    fish: { name: '鱼干', kind: 'good', color: '#ef8f39', shape: 'fish', score: 10 },
    snack: { name: '猫条', kind: 'good', color: '#f6c247', shape: 'stick', score: 10 },
    toy: { name: '小玩具', kind: 'good', color: '#45a6ff', shape: 'ball', score: 10 },
    dry: { name: '冻干', kind: 'good', color: '#d58a55', shape: 'cube', score: 10 },
    leaf: { name: '落叶', kind: 'neutral', color: '#76a957', shape: 'leaf', score: 3 },
    floss: { name: '柳絮', kind: 'neutral', color: '#f4f0d7', shape: 'dot', score: 3 },
    petal: { name: '花瓣', kind: 'neutral', color: '#f19aba', shape: 'petal', score: 3 },
    rainDrop: { name: '雨滴', kind: 'neutral', color: '#7ec8e3', shape: 'drop', score: 3 },
    mosquito: { name: '蚊子', kind: 'neutral', color: '#333333', shape: 'bug', score: 3 },
    moth: { name: '飞蛾', kind: 'neutral', color: '#c8b178', shape: 'moth', score: 3 },
    foam: { name: '泡沫', kind: 'neutral', color: '#d8f4ff', shape: 'bubble', score: 3 },
    ball: { name: '乒乓球', kind: 'hazard', color: '#ffffff', shape: 'ball', score: 8 },
    stone: { name: '小石子', kind: 'hazard', color: '#666a70', shape: 'stone', score: 8 },
    bag: { name: '塑料袋', kind: 'hazard', color: '#d9e3ef', shape: 'bag', score: 8 },
    branch: { name: '硬枯枝', kind: 'hazard', color: '#79533a', shape: 'branch', score: 8 },
    bird: { name: '飞鸟冲撞', kind: 'hazard', color: '#3d4045', shape: 'bird', score: 8 },
    potLeaf: { name: '盆栽小叶', kind: 'hazard', color: '#38834b', shape: 'leaf', score: 8 }
  };

  var WEATHER = [
    {
      key: 'sunny',
      name: '晴天',
      sky: ['#8fd3ff', '#f6f1d5'],
      frame: '#b76b3e',
      ledge: '#dfb56b',
      speed: 1,
      spawn: 1,
      hazard: 0.18,
      windowScale: 1,
      wobble: 0.2,
      pool: ['fish', 'snack', 'toy', 'leaf', 'floss', 'petal', 'ball', 'bird']
    },
    {
      key: 'sunset',
      name: '黄昏',
      sky: ['#ff9b65', '#6d5d90'],
      frame: '#8f513a',
      ledge: '#c58653',
      speed: 1.08,
      spawn: 0.95,
      hazard: 0.22,
      windowScale: 1,
      wobble: 0.45,
      pool: ['fish', 'dry', 'mosquito', 'petal', 'floss', 'ball', 'stone']
    },
    {
      key: 'rain',
      name: '雨天',
      sky: ['#6f8fa5', '#303d52'],
      frame: '#7b5e51',
      ledge: '#9a7a64',
      speed: 1.12,
      spawn: 0.9,
      hazard: 0.25,
      windowScale: 0.7,
      wobble: 0.25,
      pool: ['snack', 'rainDrop', 'foam', 'leaf', 'branch', 'bag', 'stone']
    },
    {
      key: 'wind',
      name: '大风',
      sky: ['#b6ced6', '#6d8391'],
      frame: '#9b6445',
      ledge: '#c38b5f',
      speed: 1.28,
      spawn: 0.82,
      hazard: 0.32,
      windowScale: 1,
      wobble: 1.1,
      pool: ['fish', 'toy', 'leaf', 'floss', 'bag', 'branch', 'bird']
    },
    {
      key: 'typhoon',
      name: '台风',
      sky: ['#253341', '#131923'],
      frame: '#5e514a',
      ledge: '#74675d',
      speed: 1.55,
      spawn: 0.55,
      hazard: 0.48,
      windowScale: 0.82,
      wobble: 1.45,
      pool: ['dry', 'rainDrop', 'foam', 'bag', 'stone', 'branch', 'bird']
    },
    {
      key: 'night',
      name: '夏夜',
      sky: ['#16214a', '#071026'],
      frame: '#6b574f',
      ledge: '#9b765e',
      speed: 1.1,
      spawn: 0.88,
      hazard: 0.24,
      windowScale: 1,
      wobble: 0.35,
      pool: ['snack', 'dry', 'moth', 'rainDrop', 'potLeaf', 'ball']
    }
  ];

  var ACHIEVEMENTS = [
    { key: 'proudFace', title: '傲娇表情', test: function (stats) { return stats.tenComboCount >= 5; } },
    { key: 'woodFrame', title: '木质窗台', test: function (stats) { return stats.rainNoMistake; } },
    { key: 'humanFrame', title: '纪念头像框', test: function (stats) { return stats.humanEgg; } },
    { key: 'braveCat', title: '无畏小猫', test: function (stats) { return stats.typhoonNoDamageWeek === getWeekKey(); } }
  ];

  resize();
  initSounds();
  initWeatherBits();
  showHome();
  bindInput();
  raf(loop);

  function createWxFallback() {
    var storage = {};
    return {
      createCanvas: function () {
        if (typeof document !== 'undefined') {
          var el = document.createElement('canvas');
          document.body.style.margin = '0';
          document.body.style.overflow = 'hidden';
          document.body.appendChild(el);
          return el;
        }
        return { width: 375, height: 667, getContext: function () { return {}; } };
      },
      getSystemInfoSync: function () {
        return {
          windowWidth: typeof innerWidth === 'number' ? innerWidth : 375,
          windowHeight: typeof innerHeight === 'number' ? innerHeight : 667,
          pixelRatio: typeof devicePixelRatio === 'number' ? devicePixelRatio : 1
        };
      },
      getStorageSync: function (key) { return storage[key]; },
      setStorageSync: function (key, value) { storage[key] = value; },
      onTouchStart: function () {},
      onTouchMove: function () {},
      onTouchEnd: function () {},
      onWindowResize: function () {},
      shareAppMessage: function () {},
      login: function (opts) { if (opts && opts.success) opts.success({ code: 'dev-code' }); },
      getUserProfile: function (opts) {
        if (opts && opts.success) opts.success({ userInfo: { nickName: '窗边小猫' } });
      },
      showModal: function (opts) {
        if (opts && opts.success) opts.success({ confirm: true, content: opts.placeholderText || '窗边小猫' });
      },
      vibrateShort: function () {},
      createInnerAudioContext: function () {
        return { src: '', volume: 1, play: function () {}, stop: function () {}, destroy: function () {} };
      }
    };
  }

  function resize() {
    var info = wxApi.getSystemInfoSync ? wxApi.getSystemInfoSync() : {};
    VIEW.w = info.windowWidth || 375;
    VIEW.h = info.windowHeight || 667;
    VIEW.dpr = info.pixelRatio || 1;
    VIEW.safeTop = Math.max(88, (info.statusBarHeight || 0) + 58);
    if (wxApi.getMenuButtonBoundingClientRect) {
      try {
        var menuRect = wxApi.getMenuButtonBoundingClientRect();
        if (menuRect && menuRect.bottom) VIEW.safeTop = Math.max(VIEW.safeTop, menuRect.bottom + 28);
      } catch (error) {}
    }
    canvas.width = Math.floor(VIEW.w * VIEW.dpr);
    canvas.height = Math.floor(VIEW.h * VIEW.dpr);
    if (canvas.style) {
      canvas.style.width = VIEW.w + 'px';
      canvas.style.height = VIEW.h + 'px';
    }
    if (ctx.setTransform) {
      ctx.setTransform(VIEW.dpr, 0, 0, VIEW.dpr, 0, 0);
    } else if (ctx.scale) {
      ctx.scale(VIEW.dpr, VIEW.dpr);
    }
  }

  function initSounds() {
    if (!wxApi.createInnerAudioContext) return;
    sounds = {
      catch: createSound('assets/sfx/catch.wav', 0.35),
      hit: createSound('assets/sfx/hit.wav', 0.38),
      miss: createSound('assets/sfx/miss.wav', 0.28),
      combo: createSound('assets/sfx/combo.wav', 0.32)
    };
  }

  function createSound(src, volume) {
    try {
      var audio = wxApi.createInnerAudioContext();
      audio.src = src;
      audio.volume = volume;
      audio.obeyMuteSwitch = false;
      return audio;
    } catch (error) {
      return null;
    }
  }

  function playSound(name) {
    var audio = sounds[name];
    if (!audio) return;
    try {
      audio.stop();
      audio.play();
    } catch (error) {}
  }

  function ensurePlayerProfile(next) {
    if (player && player.name && (player.openid || player.unionid || player.localId)) {
      if (next) next();
      return;
    }

    var fallbackName = '窗边小猫';
    var identity = {};
    var finish = function (name) {
      var id = identity.openid || identity.unionid || identity.localId || ('local-' + Date.now());
      player = {
        name: String(name || fallbackName).slice(0, 12),
        id: id,
        openid: identity.openid || '',
        unionid: identity.unionid || '',
        localId: identity.localId || id,
        loginCode: identity.loginCode || '',
        loginProvider: identity.loginProvider || 'wx.login',
        authedAt: Date.now()
      };
      writeStorage(STORAGE.player, player);
      if (next) next();
    };

    var askName = function (name) {
      if (wxApi.showModal) {
        wxApi.showModal({
          title: '给自己起个名字',
          editable: true,
          placeholderText: name || fallbackName,
          success: function (res) {
            finish((res && res.content) || name || fallbackName);
          },
          fail: function () {
            finish(name || fallbackName);
          }
        });
      } else {
        finish(name || fallbackName);
      }
    };

    var resolveIdentity = function (loginRes, done) {
      var code = loginRes && loginRes.code ? loginRes.code : '';
      var finishIdentity = function (data) {
        data = data || {};
        identity = {
          openid: data.openid || data.openId || '',
          unionid: data.unionid || data.unionId || '',
          localId: data.localId || readStorage('windowCat.localId', ''),
          loginCode: code,
          loginProvider: data.loginProvider || 'wx.login'
        };
        if (!identity.localId) {
          identity.localId = 'local-' + Date.now() + '-' + Math.floor(Math.random() * 100000);
          writeStorage('windowCat.localId', identity.localId);
        }
        done();
      };

      if (resolveWechatIdentity) {
        try {
          var result = resolveWechatIdentity(code, loginRes, finishIdentity);
          if (result && typeof result.then === 'function') {
            result.then(finishIdentity).catch(function () { finishIdentity({}); });
          } else if (result) {
            finishIdentity(result);
          }
          return;
        } catch (error) {
          finishIdentity({});
          return;
        }
      }

      if (wxApi.cloud && wxApi.cloud.callFunction) {
        wxApi.cloud.callFunction({
          name: 'login',
          data: { code: code },
          success: function (res) {
            finishIdentity((res && (res.result || res.data)) || {});
          },
          fail: function () {
            finishIdentity({});
          }
        });
        return;
      }

      finishIdentity({});
    };

    var getProfile = function () {
      if (wxApi.getUserProfile) {
        wxApi.getUserProfile({
          desc: '用于记录排行榜昵称',
          success: function (res) {
            var info = res && res.userInfo ? res.userInfo : {};
            askName(info.nickName || fallbackName);
          },
          fail: function () {
            askName(fallbackName);
          }
        });
      } else {
        askName(fallbackName);
      }
    };

    if (wxApi.login) {
      wxApi.login({
        success: function (res) {
          resolveIdentity(res, getProfile);
        },
        fail: function () {
          resolveIdentity({}, getProfile);
        }
      });
    } else {
      resolveIdentity({}, getProfile);
    }
  }

  function bindInput() {
    if (externalInput) return;

    if (wxApi.onWindowResize) {
      wxApi.onWindowResize(function () {
        resize();
        initWeatherBits();
      });
    }

    if (wxApi.onTouchStart) {
      wxApi.onTouchStart(function (event) {
        handleTouchStart(getPoint(event));
      });
    }
    if (wxApi.onTouchMove) {
      wxApi.onTouchMove(function (event) {
        handleTouchMove(getPoint(event));
      });
    }
    if (wxApi.onTouchEnd) {
      wxApi.onTouchEnd(function (event) {
        handleTouchEnd(getPoint(event));
      });
    }

    if (canvas.addEventListener) {
      canvas.addEventListener('mousedown', function (event) {
        handleTouchStart({ x: event.clientX, y: event.clientY });
      });
      canvas.addEventListener('mousemove', function (event) {
        handleTouchMove({ x: event.clientX, y: event.clientY });
      });
      canvas.addEventListener('mouseup', function (event) {
        handleTouchEnd({ x: event.clientX, y: event.clientY });
      });
      canvas.addEventListener('touchstart', function (event) {
        var t = event.touches[0];
        handleTouchStart({ x: t.clientX, y: t.clientY });
      });
      canvas.addEventListener('touchmove', function (event) {
        var t = event.touches[0];
        handleTouchMove({ x: t.clientX, y: t.clientY });
      });
      canvas.addEventListener('touchend', function (event) {
        var t = event.changedTouches[0];
        handleTouchEnd({ x: t.clientX, y: t.clientY });
      });
    }
  }

  function getPoint(event) {
    var t = (event.changedTouches && event.changedTouches[0]) || (event.touches && event.touches[0]) || event;
    return { x: t.clientX || t.x || t.pageX || 0, y: t.clientY || t.y || t.pageY || 0 };
  }

  function handleTouchStart(point) {
    touchStart = { x: point.x, y: point.y, time: Date.now() };

    if (screen === 'playing') {
      draggingCat = true;
      moveCatTo(point.x);
      setCatMood('focus', 0.22);
    }
  }

  function handleTouchMove(point) {
    if (screen === 'playing' && draggingCat) {
      moveCatTo(point.x);
    }
  }

  function handleTouchEnd(point) {
    if (!touchStart) return;

    if (screen !== 'playing') {
      handleButtonTap(point.x, point.y);
      touchStart = null;
      return;
    }

    if (draggingCat) moveCatTo(point.x);
    draggingCat = false;
    touchStart = null;
  }

  function loop(now) {
    var dt = Math.min(0.035, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;

    update(dt, now);
    render(now);
    raf(loop);
  }

  function showHome() {
    screen = 'home';
    buttons = [];
    cat = createCat();
    state = createState(false);
  }

  function requestStartFlow() {
    ensurePlayerProfile(function () {
      showDifficultySelect();
    });
  }

  function showDifficultySelect() {
    screen = 'difficulty';
    buttons = [];
    cat = createCat();
    state = createState(false);
  }

  function startGame(difficulty) {
    currentDifficulty = normalizeDifficulty(difficulty || currentDifficulty);
    boardDifficulty = currentDifficulty;
    screen = 'playing';
    state = createState(true);
    cat = createCat();
    particles = [];
    weatherBits = [];
    initWeatherBits();
  }

  function createState(active) {
    return {
      active: active,
      difficulty: normalizeDifficulty(currentDifficulty),
      score: 0,
      lives: 3,
      combo: 0,
      bestCombo: 0,
      perfectStreak: 0,
      spawned: 0,
      mistakes: 0,
      damage: 0,
      rainMistake: false,
      typhoonDamage: false,
      elapsed: 0,
      spawnTimer: 0.65,
      weatherIndex: 0,
      weatherTimer: 0,
      nextWeatherAt: 14,
      items: [],
      floating: [],
      catches: 0,
      eggTime: 0,
      eggPlayed: !!readStorage(STORAGE.egg, false),
      pauseAfterEgg: false,
      lastMood: 'idle'
    };
  }

  function createCat() {
    var b = getWindowBounds();
    var startX = VIEW.w / 2;
    if (b && b.w) startX = Math.max(b.x + CAT_RADIUS, Math.min(b.x + b.w - CAT_RADIUS, startX));
    return {
      x: startX,
      targetX: startX,
      radius: CAT_RADIUS,
      mood: 'idle',
      moodTime: 0,
      blink: 0,
      yOffset: 0,
      action: 'rest',
      tail: 0
    };
  }

  function update(dt, now) {
    updateParticles(dt);
    updateFloating(dt);

    if (screen === 'egg') {
      state.eggTime += dt;
      if (state.eggTime >= 3.1) {
        screen = 'playing';
        cat.mood = 'idle';
        cat.action = 'rest';
      }
      return;
    }

    if (screen !== 'playing') return;

    state.elapsed += dt;
    state.weatherTimer += dt;
    state.spawnTimer -= dt;

    if (state.weatherTimer >= state.nextWeatherAt) {
      switchWeather();
    }

    if (state.spawnTimer <= 0) {
      spawnItem(now);
      state.spawnTimer = getSpawnInterval();
    }

    updateCat(dt);
    updateItems(dt, now);

    if (state.lives <= 0) {
      finishGame();
    }
  }

  function updateCat(dt) {
    var bounds = getWindowBounds();
    var minX = bounds.x + cat.radius;
    var maxX = bounds.x + bounds.w - cat.radius;
    cat.targetX = Math.max(minX, Math.min(maxX, cat.targetX || VIEW.w / 2));
    cat.x += (cat.targetX - cat.x) * Math.min(1, dt * 18);

    cat.moodTime = Math.max(0, cat.moodTime - dt);
    cat.tail += dt * (state.combo >= 6 ? 6 : 3);
    cat.blink += dt;
    cat.yOffset = Math.sin(Date.now() / 360) * 2;

    if (cat.moodTime <= 0) {
      if (state.combo >= 8) cat.mood = 'sleepy';
      else if (state.combo >= 3) cat.mood = 'focus';
      else cat.mood = 'idle';
      cat.action = 'rest';
    }
  }

  function updateItems(dt, now) {
    var weather = getWeather();
    var bounds = getWindowBounds();
    var missLine = getCatY() + 48;

    for (var i = state.items.length - 1; i >= 0; i--) {
      var item = state.items[i];
      item.age += dt;
      item.x += item.vx * dt + Math.sin(item.age * item.waveRate + item.phase) * weather.wobble * 15 * dt;
      item.y += item.vy * dt;
      item.rot += item.spin * dt;

      if (!item.entered && item.y > bounds.y + 16) {
        item.entered = true;
      }

      if (!item.resolved && collidesWithCat(item)) {
        catchFallingItem(item);
      }

      if (!item.resolved && item.y >= missLine) {
        missFallingItem(item);
      }

      if (item.y > VIEW.h + 70 || item.resolved) {
        state.items.splice(i, 1);
      }
    }
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 80 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function updateFloating(dt) {
    if (!state || !state.floating) return;
    for (var i = state.floating.length - 1; i >= 0; i--) {
      var f = state.floating[i];
      f.life -= dt;
      f.y -= dt * 34;
      if (f.life <= 0) state.floating.splice(i, 1);
    }
  }

  function getWeather() {
    return WEATHER[state ? state.weatherIndex : 0];
  }

  function switchWeather() {
    var previous = state.weatherIndex;
    if (state.elapsed > 42 && Math.random() < 0.38) {
      state.weatherIndex = 4;
    } else {
      while (state.weatherIndex === previous) {
        state.weatherIndex = Math.floor(Math.random() * WEATHER.length);
      }
    }
    state.weatherTimer = 0;
    state.nextWeatherAt = 11 + Math.random() * 10;
    initWeatherBits();
    pushFloat(getWeather().name, VIEW.w / 2, getWindowBounds().y + 24, '#ffffff');
  }

  function getSpawnInterval() {
    var weather = getWeather();
    var base = Math.max(0.42, 1.12 - state.elapsed * 0.011);
    if (state.spawned < 10) base += 0.3;
    if (state.combo >= 8) base *= 0.94;
    return base * weather.spawn * (0.85 + Math.random() * 0.3);
  }

  function spawnItem(now) {
    var weather = getWeather();
    var bounds = getWindowBounds();
    var id = pickItemForWeather(weather);
    var def = ITEM_TYPES[id];
    var size = def.kind === 'hazard' ? 24 + Math.random() * 11 : 22 + Math.random() * 10;
    var x = bounds.x + 20 + Math.random() * Math.max(30, bounds.w - 40);
    var speedBase = 130 + state.elapsed * 3.2 + Math.random() * 70;

    state.items.push({
      id: id,
      def: def,
      x: x,
      y: bounds.y - 60 - Math.random() * 80,
      vx: (Math.random() - 0.5) * 45 * weather.wobble,
      vy: speedBase * weather.speed,
      size: size,
      age: 0,
      phase: Math.random() * Math.PI * 2,
      waveRate: 5 + Math.random() * 5,
      spin: (Math.random() - 0.5) * 4,
      rot: 0,
      entered: false,
      resolved: false
    });
    state.spawned += 1;
  }

  function pickItemForWeather(weather) {
    var hazardRate = weather.hazard + Math.min(0.18, state.elapsed * 0.002);
    if (state.spawned < 10) hazardRate *= 0.45;
    var goodRate = 0.34;
    var roll = Math.random();
    var wanted = roll < hazardRate ? 'hazard' : (roll < hazardRate + goodRate ? 'good' : 'neutral');
    var pool = weather.pool.filter(function (id) { return ITEM_TYPES[id].kind === wanted; });
    if (!pool.length) pool = weather.pool;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function moveCatTo(x) {
    if (!cat) return;
    var bounds = getWindowBounds();
    var minX = bounds.x + cat.radius;
    var maxX = bounds.x + bounds.w - cat.radius;
    cat.targetX = Math.max(minX, Math.min(maxX, x));
    cat.x = cat.targetX;
    cat.action = 'reach';
  }

  function collidesWithCat(item) {
    if (!cat) return false;
    var catY = getCatY() - 16;
    var dx = item.x - cat.x;
    var dy = item.y - catY;
    var reach = cat.radius + item.size * 0.34;
    return dx * dx + dy * dy <= reach * reach;
  }

  function catchFallingItem(item) {
    if (item.resolved) return;
    item.resolved = true;

    if (item.def.kind === 'hazard') {
      state.lives -= 1;
      state.damage += 1;
      state.combo = 0;
      state.perfectStreak = 0;
      state.mistakes += 1;
      if (getWeather().key === 'typhoon') state.typhoonDamage = true;
      setCatMood('hurt', 0.9);
      burst(item.x, item.y, '#ffb1a8', 14);
      pushFloat('生命 -1', item.x, item.y - 12, '#ffebe8');
      pushFloat('连击清零', item.x, item.y + 12, '#ffffff');
      playSound('hit');
      vibrate();
      return;
    }

    state.catches += 1;
    var gain = addScore(item.def.score, item.def.kind === 'good', item.x, item.y);
    state.combo = Math.min(99, state.combo + 1);
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    state.perfectStreak += 1;
    setCatMood(item.def.kind === 'good' ? 'happy' : 'plain', 0.65);
    burst(item.x, item.y, item.def.kind === 'good' ? '#ffe28f' : '#d8f7ff', 10);
    pushFloat('+' + gain, item.x, item.y - 28, '#fff7bb');
    pushFloat('连击 x' + state.combo, item.x, item.y - 4, '#ffffff');
    if (state.catches % 10 === 0) {
      pushFloat('已接住 ' + state.catches + ' 次', VIEW.w / 2, getWindowBounds().y + 52, '#fff7bb');
      playSound('combo');
    } else {
      playSound('catch');
    }
    vibrate();

    if (state.combo === 10) {
      registerTenCombo();
    }
    if (state.perfectStreak >= 10) {
      triggerHumanEgg();
    }
  }

  function missFallingItem(item) {
    if (item.resolved) return;
    item.resolved = true;

    if (item.def.kind === 'hazard') {
      addScore(item.def.score, true, item.x, item.y);
      state.combo = Math.min(99, state.combo + 1);
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.perfectStreak += 1;
      setCatMood('proud', 0.55);
      pushFloat('躲过 +8', item.x, getCatY() - 30, '#d8f7ff');
      playSound('catch');
      return;
    }

    if (item.def.kind === 'good') {
      setCatMood('sad', 0.6);
      state.combo = 0;
      state.perfectStreak = 0;
      state.mistakes += 1;
      if (getWeather().key === 'rain') state.rainMistake = true;
      pushFloat('漏接', item.x, getCatY() - 26, '#ffffff');
      playSound('miss');
    }
  }

  function resolveAction(action) {
    var item = findActionableItem();
    if (!item) {
      setCatMood(action === 'catch' ? 'curious' : 'dodge', 0.35);
      return;
    }
    resolveItem(item, action, false);
  }

  function findActionableItem() {
    var bounds = getWindowBounds();
    var candidates = state.items.filter(function (item) {
      return !item.resolved
        && item.y > bounds.y - 10
        && item.y < getCatY() + 16
        && item.x > bounds.x - 35
        && item.x < bounds.x + bounds.w + 35;
    });
    candidates.sort(function (a, b) { return b.y - a.y; });
    return candidates[0];
  }

  function autoResolve(item) {
    if (item.def.kind === 'hazard') {
      resolveItem(item, 'catch', true);
    } else if (item.def.kind === 'good') {
      resolveItem(item, 'dodge', true);
    } else {
      item.resolved = true;
    }
  }

  function resolveItem(item, action, automatic) {
    if (item.resolved) return;
    var kind = item.def.kind;
    item.resolved = true;

    if (kind === 'neutral') {
      addScore(item.def.score, false);
      setCatMood('plain', 0.45);
      burst(item.x, item.y, '#d9f2ff', 5);
      return;
    }

    var correct = (kind === 'good' && action === 'catch') || (kind === 'hazard' && action === 'dodge');
    if (correct) {
      addScore(item.def.score, true);
      state.combo = Math.min(10, state.combo + 1);
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.perfectStreak += 1;
      setCatMood(kind === 'good' ? 'happy' : 'proud', 0.75);
      burst(item.x, item.y, kind === 'good' ? '#ffd776' : '#9ee6ff', 9);
      vibrate();

      if (state.combo === 10) {
        registerTenCombo();
      }
      if (state.perfectStreak >= 10) {
        triggerHumanEgg();
      }
    } else {
      if (kind === 'hazard') {
        state.lives -= 1;
        state.damage += 1;
        if (getWeather().key === 'typhoon') state.typhoonDamage = true;
        setCatMood('hurt', 0.9);
        burst(item.x, item.y, '#ff6b66', 12);
        vibrate();
      } else {
        state.score = Math.max(0, state.score - 5);
        setCatMood('sad', 0.8);
        burst(item.x, item.y, '#b4b7c9', 6);
      }
      state.combo = 0;
      state.perfectStreak = 0;
      state.mistakes += 1;
      if (getWeather().key === 'rain') state.rainMistake = true;
      if (!automatic) pushFloat('断了', item.x, item.y, '#ffffff');
    }
  }

  function addScore(base, comboEnabled, x, y) {
    var bonus = comboEnabled ? Math.floor(base * Math.min(state.combo, 10) * 0.12) : 0;
    var gain = base + bonus;
    state.score += gain;
    if (x === undefined) pushFloat('+' + gain, VIEW.w * 0.77, 90, '#fff4a8');
    return gain;
  }

  function setCatMood(mood, time) {
    cat.mood = mood;
    cat.moodTime = time;
    cat.action = mood === 'proud' || mood === 'dodge' ? 'dodge' : (mood === 'happy' ? 'catch' : 'rest');
  }

  function triggerHumanEgg() {
    if (state.eggPlayed) return;
    state.eggPlayed = true;
    writeStorage(STORAGE.egg, true);
    var stats = readStats();
    stats.humanEgg = true;
    writeStats(stats);
    unlockAchievements(stats);
    state.eggTime = 0;
    screen = 'egg';
    cat.mood = 'human';
    cat.moodTime = 3.2;
    pushFloat('隐藏瞬间', VIEW.w / 2, VIEW.h * 0.22, '#ffffff');
  }

  function registerTenCombo() {
    var stats = readStats();
    stats.tenComboCount = (stats.tenComboCount || 0) + 1;
    writeStats(stats);
    unlockAchievements(stats);
  }

  function finishGame() {
    screen = 'result';
    state.active = false;

    var best = readStorage(getBestKey(currentDifficulty), 0);
    if (state.score > best) {
      writeStorage(getBestKey(currentDifficulty), state.score);
    }

    var stats = readStats();
    stats.games = (stats.games || 0) + 1;
    stats.bestCombo = Math.max(stats.bestCombo || 0, state.bestCombo);
    if (!state.rainMistake && state.elapsed > 25 && getWeather().key === 'rain') stats.rainNoMistake = true;
    if (!state.typhoonDamage && state.elapsed > 35 && getWeather().key === 'typhoon') stats.typhoonNoDamageWeek = getWeekKey();
    writeStats(stats);
    unlockAchievements(stats);
    updateBoard(state.score);
    resultQuote = getResultQuote();
  }

  function getResultQuote() {
    if (state.bestCombo >= 10) return '窗台传说刚刚路过';
    if (state.score >= 260) return '犯困还能通关，小区第一懒猫';
    if (state.damage === 0) return '一根毛都没乱';
    if (state.mistakes >= 4) return '今天的窗外很有想法';
    return '猫猫表示还能再摸一分钟';
  }

  function getWindowBounds() {
    var weather = getWeather();
    var margin = Math.max(28, VIEW.w * 0.09);
    var top = Math.max(VIEW.safeTop + 64, VIEW.h * 0.2);
    var width = VIEW.w - margin * 2;
    var maxHeight = Math.max(260, VIEW.h - top - 176);
    var height = Math.min(maxHeight, width * 1.35);
    var shrink = weather.windowScale;
    var w = width * shrink;
    return {
      x: (VIEW.w - w) / 2,
      y: top,
      w: w,
      h: height,
      fullX: margin,
      fullW: width
    };
  }

  function getCatY() {
    var bounds = getWindowBounds();
    return Math.min(VIEW.h - 128, bounds.y + bounds.h - 52);
  }

  function render(now) {
    var weather = getWeather();
    clear();
    renderBackground(weather, now);
    renderWindow(weather, now);

    if (screen === 'home') {
      renderHome();
      return;
    }

    if (screen === 'difficulty') {
      renderDifficultySelect();
      return;
    }

    renderItems(now);
    renderCat(now);
    renderParticles();
    renderFloating();

    if (screen === 'playing') {
      renderHud();
    } else if (screen === 'egg') {
      renderEggOverlay();
    } else if (screen === 'result') {
      renderResult();
    } else if (screen === 'board') {
      renderBoard();
    } else if (screen === 'collection') {
      renderCollection();
    }
  }

  function clear() {
    ctx.clearRect(0, 0, VIEW.w, VIEW.h);
  }

  function renderBackground(weather, now) {
    var gradient = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    gradient.addColorStop(0, weather.sky[0]);
    gradient.addColorStop(1, weather.sky[1]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);

    drawDistantBuildings(weather);
    drawWeatherEffects(weather, now);
  }

  function drawDistantBuildings(weather) {
    var base = VIEW.h * 0.62;
    ctx.save();
    ctx.globalAlpha = weather.key === 'night' || weather.key === 'typhoon' ? 0.35 : 0.22;
    ctx.fillStyle = '#20303a';
    for (var i = 0; i < 7; i++) {
      var w = 44 + (i % 3) * 16;
      var h = 96 + (i % 4) * 28;
      var x = i * 58 - 18;
      ctx.fillRect(x, base - h, w, h);
      ctx.fillStyle = weather.key === 'night' ? '#ffd36d' : '#ffffff';
      for (var r = 0; r < 5; r++) {
        for (var c = 0; c < 2; c++) {
          if ((r + c + i) % 3 !== 0) ctx.fillRect(x + 9 + c * 17, base - h + 16 + r * 18, 7, 8);
        }
      }
      ctx.fillStyle = '#20303a';
    }
    ctx.restore();
  }

  function drawWeatherEffects(weather, now) {
    if (weather.key === 'rain' || weather.key === 'typhoon') {
      ctx.save();
      ctx.strokeStyle = weather.key === 'typhoon' ? 'rgba(190,225,255,0.58)' : 'rgba(210,238,255,0.45)';
      ctx.lineWidth = weather.key === 'typhoon' ? 2 : 1;
      for (var i = 0; i < weatherBits.length; i++) {
        var r = weatherBits[i];
        r.y += (weather.key === 'typhoon' ? 13 : 8);
        r.x += weather.key === 'typhoon' ? -5 : -1.5;
        if (r.y > VIEW.h + 20) {
          r.y = -20;
          r.x = Math.random() * VIEW.w;
        }
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - 8, r.y + r.len);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (weather.key === 'wind' || weather.key === 'typhoon') {
      ctx.save();
      ctx.strokeStyle = weather.key === 'typhoon' ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 2;
      for (var j = 0; j < 8; j++) {
        var y = 92 + j * 48 + Math.sin(now / 380 + j) * 14;
        ctx.beginPath();
        ctx.moveTo(-20, y);
        ctx.bezierCurveTo(VIEW.w * 0.26, y - 18, VIEW.w * 0.62, y + 18, VIEW.w + 24, y - 8);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (weather.key === 'night') {
      ctx.save();
      for (var k = 0; k < weatherBits.length; k++) {
        var f = weatherBits[k];
        f.x += Math.sin(now / 700 + k) * 0.25;
        f.y += Math.cos(now / 900 + k) * 0.18;
        ctx.globalAlpha = 0.45 + Math.sin(now / 300 + k) * 0.25;
        ctx.fillStyle = '#e9ff8f';
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.len, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function renderWindow(weather, now) {
    var b = getWindowBounds();
    var fullX = b.fullX;
    var fullW = b.fullW;
    var curtainShift = Math.sin(now / 330) * (weather.key === 'wind' || weather.key === 'typhoon' ? 16 : 3);

    ctx.save();
    ctx.fillStyle = 'rgba(29, 24, 24, 0.22)';
    roundRect(fullX - 10, b.y - 10, fullW + 20, b.h + 94, 8);
    ctx.fill();

    ctx.fillStyle = weather.frame;
    roundRect(fullX, b.y, fullW, b.h + 28, 6);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(b.x + 14, b.y + 16, b.w - 28, b.h - 30);

    ctx.strokeStyle = shade(weather.frame, -24);
    ctx.lineWidth = 10;
    ctx.strokeRect(b.x + 7, b.y + 7, b.w - 14, b.h - 14);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(VIEW.w / 2, b.y + 12);
    ctx.lineTo(VIEW.w / 2, b.y + b.h - 12);
    ctx.moveTo(b.x + 12, b.y + b.h * 0.52);
    ctx.lineTo(b.x + b.w - 12, b.y + b.h * 0.52);
    ctx.stroke();

    if (weather.key === 'rain') {
      ctx.fillStyle = 'rgba(55, 64, 78, 0.48)';
      ctx.fillRect(fullX + 8, b.y + b.h * 0.48, fullW - 16, b.h * 0.21);
    }

    if (weather.key === 'wind' || weather.key === 'typhoon') {
      ctx.fillStyle = weather.key === 'typhoon' ? 'rgba(52,64,83,0.56)' : 'rgba(255,244,217,0.48)';
      ctx.beginPath();
      ctx.moveTo(fullX + 10 + curtainShift, b.y + 4);
      ctx.quadraticCurveTo(fullX + 42 + curtainShift * 1.4, b.y + b.h * 0.5, fullX + 18 - curtainShift, b.y + b.h + 12);
      ctx.lineTo(fullX - 8, b.y + b.h + 12);
      ctx.lineTo(fullX - 8, b.y + 4);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = weather.ledge;
    roundRect(fullX - 18, b.y + b.h + 14, fullW + 36, 44, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(fullX - 8, b.y + b.h + 20, fullW + 16, 8);
    ctx.restore();
  }

  function renderHome() {
    buttons = [];
    var b = getWindowBounds();
    cat.mood = 'idle';
    renderCat(Date.now());

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '700 42px sans-serif';
    ctx.fillText('翻窗猫', VIEW.w / 2, Math.max(72, b.y - 34));
    ctx.font = '15px sans-serif';
    ctx.globalAlpha = 0.86;
    ctx.fillText('一秒抉择，猫猫接万物', VIEW.w / 2, Math.max(96, b.y - 10));
    ctx.globalAlpha = 1;
    ctx.restore();

    var y = Math.min(VIEW.h - 172, b.y + b.h + 82);
    if (player && player.name) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 15px sans-serif';
      ctx.fillText('玩家：' + player.name, VIEW.w / 2, y - 16);
      ctx.restore();
    }
    drawButton('start', player && player.name ? '选择难度' : '微信登录', VIEW.w / 2 - 86, y, 172, 46, '#ffcf5c');
    drawButton('board', '小区公告栏', VIEW.w / 2 - 86, y + 58, 172, 42, '#ffffff');
    drawButton('collection', '收藏', VIEW.w / 2 - 86, y + 110, 172, 42, '#ffffff');
  }

  function renderDifficultySelect() {
    drawModal(28, VIEW.h * 0.13, VIEW.w - 56, Math.min(460, VIEW.h * 0.72));
    buttons = [];
    var x = VIEW.w / 2;
    var top = VIEW.h * 0.17;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2c2a2f';
    ctx.font = '700 25px sans-serif';
    ctx.fillText('选择难度', x, top + 18);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#6c6266';
    ctx.fillText('玩家：' + ((player && player.name) || '窗边小猫'), x, top + 48);
    ctx.restore();

    drawDifficultyCard('difficulty_easy', DIFFICULTY.easy, x - 124, top + 78, 248, 82, '#fff4c8');
    drawDifficultyCard('difficulty_medium', DIFFICULTY.medium, x - 124, top + 176, 248, 82, '#e9f5ff');
    drawButton('home', '回到首页', x - 84, top + 286, 168, 42, '#ffffff');
  }

  function drawDifficultyCard(id, data, x, y, w, h, color) {
    buttons.push({ id: id, x: x, y: y, w: w, h: h });
    ctx.save();
    ctx.fillStyle = color;
    roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(42,33,30,0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2f2b30';
    ctx.font = '700 22px sans-serif';
    ctx.fillText(data.label, x + 22, y + 34);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#746a6d';
    ctx.fillText(data.hint, x + 22, y + 60);
    ctx.textAlign = 'right';
    ctx.font = '700 20px sans-serif';
    ctx.fillStyle = '#5a5155';
    ctx.fillText('开始', x + w - 22, y + 48);
    ctx.restore();
  }

  function renderHud() {
    var hudY = Math.max(14, VIEW.safeTop - 2);
    var hudMid = hudY + 29;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(10,17,25,0.32)';
    roundRect(14, hudY, VIEW.w - 28, 56, 8);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(state.score), 28, hudMid);

    ctx.textAlign = 'center';
    ctx.font = '700 18px sans-serif';
    ctx.fillText(getWeather().name, VIEW.w / 2, hudMid);

    ctx.textAlign = 'right';
    ctx.font = '700 18px sans-serif';
    ctx.fillText('x' + state.combo, VIEW.w - 28, hudMid);

    for (var i = 0; i < 3; i++) {
      drawHeart(VIEW.w - 112 + i * 22, hudY + 6, i < state.lives ? '#ff6f82' : 'rgba(255,255,255,0.28)');
    }
    ctx.restore();
  }

  function renderItems(now) {
    for (var i = 0; i < state.items.length; i++) {
      drawItem(state.items[i], now);
    }
  }

  function drawItem(item, now) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.rot);
    var showHazardHint = item.def.kind === 'hazard' && normalizeDifficulty(currentDifficulty) !== 'medium';
    if (showHazardHint) {
      drawHazardAura(item.size, now, item.age);
    }
    ctx.fillStyle = item.def.color;
    ctx.strokeStyle = showHazardHint ? 'rgba(238, 68, 68, 0.78)' : 'rgba(22, 24, 30, 0.28)';
    ctx.lineWidth = 2;

    var s = item.size;
    if (item.def.shape === 'fish') {
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.55, s * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.55, 0);
      ctx.lineTo(-s * 0.9, -s * 0.28);
      ctx.lineTo(-s * 0.9, s * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2b2b2b';
      ctx.beginPath();
      ctx.arc(s * 0.24, -s * 0.06, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.def.shape === 'stick') {
      roundRect(-s * 0.22, -s * 0.7, s * 0.44, s * 1.4, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.36)';
      ctx.fillRect(-s * 0.08, -s * 0.55, s * 0.12, s * 1.1);
    } else if (item.def.shape === 'leaf' || item.def.shape === 'petal') {
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.62);
      ctx.bezierCurveTo(s * 0.65, -s * 0.18, s * 0.35, s * 0.52, 0, s * 0.65);
      ctx.bezierCurveTo(-s * 0.45, s * 0.36, -s * 0.58, -s * 0.12, 0, -s * 0.62);
      ctx.fill();
      ctx.stroke();
    } else if (item.def.shape === 'drop') {
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.7);
      ctx.bezierCurveTo(s * 0.48, -s * 0.12, s * 0.4, s * 0.56, 0, s * 0.62);
      ctx.bezierCurveTo(-s * 0.4, s * 0.56, -s * 0.48, -s * 0.12, 0, -s * 0.7);
      ctx.fill();
      ctx.stroke();
    } else if (item.def.shape === 'bug') {
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.28, s * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#222';
      for (var b = -1; b <= 1; b += 2) {
        ctx.beginPath();
        ctx.moveTo(b * s * 0.18, -s * 0.08);
        ctx.lineTo(b * s * 0.62, -s * 0.35);
        ctx.moveTo(b * s * 0.18, s * 0.08);
        ctx.lineTo(b * s * 0.62, s * 0.36);
        ctx.stroke();
      }
    } else if (item.def.shape === 'moth') {
      ctx.beginPath();
      ctx.ellipse(-s * 0.2, 0, s * 0.36, s * 0.5, -0.45, 0, Math.PI * 2);
      ctx.ellipse(s * 0.2, 0, s * 0.36, s * 0.5, 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (item.def.shape === 'bag') {
      roundRect(-s * 0.44, -s * 0.48, s * 0.88, s * 0.92, 6);
      ctx.globalAlpha = 0.82;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.26, -s * 0.45);
      ctx.quadraticCurveTo(0, -s * 0.82, s * 0.26, -s * 0.45);
      ctx.stroke();
    } else if (item.def.shape === 'branch') {
      ctx.lineCap = 'round';
      ctx.strokeStyle = item.def.color;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-s * 0.58, s * 0.32);
      ctx.lineTo(s * 0.58, -s * 0.32);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-s * 0.1, -s * 0.05);
      ctx.lineTo(-s * 0.38, -s * 0.45);
      ctx.moveTo(s * 0.12, -s * 0.08);
      ctx.lineTo(s * 0.35, s * 0.28);
      ctx.stroke();
    } else if (item.def.shape === 'bird') {
      ctx.strokeStyle = item.def.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-s * 0.7, 0);
      ctx.quadraticCurveTo(-s * 0.25, -s * 0.5, 0, 0);
      ctx.quadraticCurveTo(s * 0.25, -s * 0.5, s * 0.7, 0);
      ctx.stroke();
    } else if (item.def.shape === 'stone') {
      ctx.beginPath();
      ctx.moveTo(-s * 0.45, -s * 0.26);
      ctx.lineTo(s * 0.12, -s * 0.48);
      ctx.lineTo(s * 0.5, -s * 0.06);
      ctx.lineTo(s * 0.34, s * 0.44);
      ctx.lineTo(-s * 0.38, s * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (item.def.shape === 'cube') {
      roundRect(-s * 0.42, -s * 0.42, s * 0.84, s * 0.84, 5);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawHazardAura(size, now, age) {
    var pulse = 0.5 + Math.sin((age || now / 1000) * 8) * 0.18;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = 'rgba(255, 79, 79, 0.18)';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = 'rgba(255, 96, 96, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function renderCat(now) {
    var b = getWindowBounds();
    var x = cat && cat.x ? cat.x : VIEW.w / 2;
    var y = getCatY() + cat.yOffset;
    var scale = Math.min(0.62, Math.max(0.48, VIEW.w / 375 * 0.55));

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    if (cat.mood === 'human' && (!state || state.eggTime >= 1)) {
      drawHuman(now);
      ctx.restore();
      return;
    }

    var fur = cat.mood === 'hurt' ? '#f2a24f' : '#ffc45f';
    var face = cat.mood === 'hurt' ? '#ffd083' : '#ffd47f';
    var stripe = '#e9852c';
    var line = '#8f4d22';
    var eye = '#4a2e24';
    var sleepy = cat.mood === 'sleepy';
    var focus = cat.mood === 'focus' || cat.mood === 'proud';
    var hurt = cat.mood === 'hurt';
    var sad = cat.mood === 'sad';
    var happy = cat.mood === 'happy';

    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, 34, 58, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#d77a30';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(44, 20);
    ctx.quadraticCurveTo(78 + Math.sin(cat.tail) * 8, 7, 58, -19);
    ctx.stroke();

    if (hurt) {
      ctx.fillStyle = fur;
      ctx.strokeStyle = line;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (var k = 0; k < 18; k++) {
        var a = -Math.PI + k * Math.PI * 2 / 18;
        var r = k % 2 === 0 ? 63 : 51;
        var px = Math.cos(a) * r;
        var py = -10 + Math.sin(a) * (r * 0.76);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = fur;
    ctx.strokeStyle = line;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-35, -35);
    ctx.lineTo(-23, -72);
    ctx.quadraticCurveTo(-13, -55, -6, -36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(35, -35);
    ctx.lineTo(23, -72);
    ctx.quadraticCurveTo(13, -55, 6, -36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe3a8';
    ctx.beginPath();
    ctx.moveTo(-30, -39);
    ctx.lineTo(-23, -60);
    ctx.lineTo(-15, -38);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(30, -39);
    ctx.lineTo(23, -60);
    ctx.lineTo(15, -38);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = face;
    ctx.strokeStyle = line;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -12, 60, 43, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.globalAlpha = 0.42;
    ctx.fillStyle = '#fff3ca';
    ctx.beginPath();
    ctx.ellipse(0, 2, 34, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(255, 139, 74, 0.38)';
    ctx.beginPath();
    ctx.ellipse(-35, -4, 15, 8, -0.12, 0, Math.PI * 2);
    ctx.ellipse(35, -4, 15, 8, 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = stripe;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-18, -45);
    ctx.quadraticCurveTo(-15, -34, -12, -28);
    ctx.moveTo(0, -48);
    ctx.quadraticCurveTo(0, -36, 0, -29);
    ctx.moveTo(18, -45);
    ctx.quadraticCurveTo(15, -34, 12, -28);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-52, -13);
    ctx.quadraticCurveTo(-42, -10, -34, -8);
    ctx.moveTo(-51, -2);
    ctx.quadraticCurveTo(-42, -2, -35, 0);
    ctx.moveTo(52, -13);
    ctx.quadraticCurveTo(42, -10, 34, -8);
    ctx.moveTo(51, -2);
    ctx.quadraticCurveTo(42, -2, 35, 0);
    ctx.stroke();

    if (cat.action === 'catch' || cat.action === 'reach') {
      drawPaw(-48, 12, -0.65);
      drawPaw(48, 12, 0.65);
    } else if (cat.action === 'dodge') {
      ctx.rotate(-0.12);
      drawPaw(-38, 20, -0.1);
      drawPaw(34, 20, 0.2);
    } else {
      drawPaw(-28, 22, 0);
      drawPaw(28, 22, 0);
    }

    ctx.strokeStyle = eye;
    ctx.fillStyle = eye;
    ctx.lineWidth = 3;
    if (hurt) {
      ctx.beginPath();
      ctx.ellipse(-18, -14, 4, 6, 0, 0, Math.PI * 2);
      ctx.ellipse(18, -14, 4, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (sleepy || sad) {
      ctx.beginPath();
      ctx.moveTo(-28, -16);
      ctx.quadraticCurveTo(-18, -10, -8, -16);
      ctx.moveTo(8, -16);
      ctx.quadraticCurveTo(18, -10, 28, -16);
      ctx.stroke();
    } else if (happy || !focus) {
      ctx.beginPath();
      ctx.moveTo(-28, -17);
      ctx.quadraticCurveTo(-18, -9, -8, -17);
      ctx.moveTo(8, -17);
      ctx.quadraticCurveTo(18, -9, 28, -17);
      ctx.stroke();
    } else {
      var h = 10;
      ctx.beginPath();
      ctx.ellipse(-18, -16, 5, h, 0, 0, Math.PI * 2);
      ctx.ellipse(18, -16, 5, h, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.beginPath();
      ctx.arc(-19, -20, 1.8, 0, Math.PI * 2);
      ctx.arc(17, -20, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#c76a65';
    ctx.beginPath();
    ctx.arc(0, -1, 3.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = eye;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (sad || hurt) {
      ctx.arc(0, 14, 10, Math.PI * 1.08, Math.PI * 1.92);
    } else if (happy || cat.mood === 'proud') {
      ctx.arc(0, 2, 12, 0.15, Math.PI - 0.15);
    } else if (sleepy) {
      ctx.moveTo(-9, 7);
      ctx.lineTo(9, 7);
    } else {
      ctx.moveTo(-8, 5);
      ctx.quadraticCurveTo(0, 10, 8, 5);
    }
    ctx.stroke();

    if (sad || hurt) {
      ctx.strokeStyle = '#7ed0ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-20, -6);
      ctx.quadraticCurveTo(-22, 7, -17, 18);
      ctx.moveTo(20, -6);
      ctx.quadraticCurveTo(22, 7, 17, 18);
      ctx.stroke();
    }

    if (sleepy) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.font = '700 16px sans-serif';
      ctx.fillText('Z', 44, -58);
    }

    if (hurt) {
      ctx.strokeStyle = '#f7e66a';
      ctx.lineWidth = 3;
      for (var i = 0; i < 6; i++) {
        var a = i * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 55, -14 + Math.sin(a) * 45);
        ctx.lineTo(Math.cos(a) * 66, -14 + Math.sin(a) * 55);
        ctx.stroke();
      }
    }

    ctx.restore();

    if (state && state.combo >= 8 && screen === 'playing') {
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = '#f4f0ff';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.restore();
    }
  }

  function drawPaw(x, y, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = '#ffc45f';
    ctx.strokeStyle = '#8f4d22';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawCrossEye(x, y) {
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 7);
    ctx.lineTo(x + 7, y + 7);
    ctx.moveTo(x + 7, y - 7);
    ctx.lineTo(x - 7, y + 7);
    ctx.stroke();
  }

  function drawHuman(now) {
    var t = state ? state.eggTime : 0;
    var grow = Math.min(1, Math.max(0, (t - 1) / 1.25));
    var alpha = Math.min(1, grow * 1.5);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#f1b35f';
    ctx.beginPath();
    ctx.ellipse(0, 38 - grow * 26, 48 - grow * 12, 35 + grow * 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f1c3a2';
    ctx.beginPath();
    ctx.arc(0, -28, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2d2a31';
    ctx.beginPath();
    ctx.arc(0, -42, 33, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-31, -42, 62, 16);

    ctx.strokeStyle = '#29252b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -26);
    ctx.quadraticCurveTo(-7, -21, 0, -26);
    ctx.moveTo(10, -26);
    ctx.quadraticCurveTo(17, -21, 24, -26);
    ctx.stroke();

    ctx.strokeStyle = '#f1c3a2';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(-35, 5);
    ctx.quadraticCurveTo(-62, -12 - Math.sin(now / 140) * 8, -70, -34);
    ctx.moveTo(35, 5);
    ctx.quadraticCurveTo(62, -12 - Math.sin(now / 140) * 8, 70, -34);
    ctx.stroke();

    ctx.globalAlpha = 1;
  }

  function renderParticles() {
    ctx.save();
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderFloating() {
    if (!state || !state.floating) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '700 17px sans-serif';
    for (var i = 0; i < state.floating.length; i++) {
      var f = state.floating[i];
      ctx.globalAlpha = Math.max(0, f.life / f.max);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  function renderEggOverlay() {
    var t = state.eggTime;
    ctx.save();
    if (t < 1) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.15 + t * 0.55) + ')';
      ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    } else {
      var flash = t > 2.65 ? Math.min(1, (t - 2.65) * 2.4) : 0;
      ctx.fillStyle = 'rgba(255,255,255,' + flash + ')';
      ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    }
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '700 20px sans-serif';
    if (t > 2.15) ctx.fillText('解锁隐藏瞬间', VIEW.w / 2, VIEW.h * 0.22);
    ctx.restore();
  }

  function renderResult() {
    drawModal(30, VIEW.h * 0.15, VIEW.w - 60, Math.min(420, VIEW.h * 0.68));
    buttons = [];
    var x = VIEW.w / 2;
    var top = VIEW.h * 0.19;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2c2a2f';
    ctx.font = '700 25px sans-serif';
    ctx.fillText('本局战绩', x, top + 28);

    ctx.font = '700 46px sans-serif';
    ctx.fillText(String(state.score), x, top + 87);

    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#66606b';
    ctx.fillText(resultQuote, x, top + 122);
    ctx.fillText(getDifficultyLabel(currentDifficulty) + ' · 最高连击 x' + state.bestCombo + ' · 本周排名 ' + getRankText(state.score), x, top + 151);

    var best = Math.max(readStorage(getBestKey(currentDifficulty), 0), state.score);
    ctx.fillText('历史最高分 ' + best, x, top + 180);
    ctx.restore();

    drawButton('restart', '再来一局', x - 92, top + 218, 184, 46, '#ffcf5c');
    drawButton('share', '分享战绩', x - 92, top + 274, 184, 42, '#ffffff');
    drawButton('home', '回窗台', x - 92, top + 326, 184, 42, '#ffffff');
  }

  function renderBoard() {
    drawModal(28, VIEW.h * 0.12, VIEW.w - 56, Math.min(470, VIEW.h * 0.74));
    buttons = [];
    boardDifficulty = normalizeDifficulty(boardDifficulty);
    var board = readBoard(boardDifficulty);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2c2a2f';
    ctx.font = '700 24px sans-serif';
    ctx.fillText(getDifficultyLabel(boardDifficulty) + '排行榜', VIEW.w / 2, VIEW.h * 0.18);

    drawButton('board_easy', '简易榜', VIEW.w / 2 - 106, VIEW.h * 0.205, 96, 34, boardDifficulty === 'easy' ? '#ffcf5c' : '#ffffff');
    drawButton('board_medium', '中等榜', VIEW.w / 2 + 10, VIEW.h * 0.205, 96, 34, boardDifficulty === 'medium' ? '#ffcf5c' : '#ffffff');

    var tags = ['小区猫王', '窗台猎手', '佛系喵神'];
    for (var i = 0; i < 3; i++) {
      var rowY = VIEW.h * 0.27 + i * 74;
      ctx.fillStyle = i === 0 ? '#fff2b9' : '#f7f1e8';
      roundRect(54, rowY, VIEW.w - 108, 56, 8);
      ctx.fill();
      ctx.fillStyle = '#2c2a2f';
      ctx.textAlign = 'left';
      ctx.font = '700 18px sans-serif';
      ctx.fillText((i + 1) + '. ' + (board[i] ? board[i].name : '空窗位'), 74, rowY + 22);
      ctx.font = '13px sans-serif';
      ctx.fillStyle = '#7d7172';
      ctx.fillText(tags[i], 74, rowY + 43);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#2c2a2f';
      ctx.font = '700 20px sans-serif';
      ctx.fillText(String(board[i] ? board[i].score : 0), VIEW.w - 74, rowY + 34);
    }
    ctx.restore();

    drawButton('home', '回窗台', VIEW.w / 2 - 84, VIEW.h * 0.74, 168, 42, '#ffcf5c');
  }

  function renderCollection() {
    drawModal(28, VIEW.h * 0.11, VIEW.w - 56, Math.min(500, VIEW.h * 0.77));
    buttons = [];
    var collection = readStorage(STORAGE.collection, {});

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2c2a2f';
    ctx.font = '700 24px sans-serif';
    ctx.fillText('猫猫收藏', VIEW.w / 2, VIEW.h * 0.17);

    for (var i = 0; i < ACHIEVEMENTS.length; i++) {
      var a = ACHIEVEMENTS[i];
      var rowY = VIEW.h * 0.23 + i * 64;
      var unlocked = !!collection[a.key];
      ctx.fillStyle = unlocked ? '#fff4d8' : '#ede7df';
      roundRect(54, rowY, VIEW.w - 108, 46, 8);
      ctx.fill();
      ctx.fillStyle = unlocked ? '#2c2a2f' : '#9a9290';
      ctx.font = '700 16px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(a.title, 74, rowY + 29);
      ctx.textAlign = 'right';
      ctx.fillText(unlocked ? '已解锁' : '未解锁', VIEW.w - 74, rowY + 29);
    }
    ctx.restore();

    drawButton('home', '回窗台', VIEW.w / 2 - 84, VIEW.h * 0.72, 168, 42, '#ffcf5c');
  }

  function drawModal(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(20, 16, 18, 0.36)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.fillStyle = '#fffaf1';
    roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(80,55,35,0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawButton(id, text, x, y, w, h, color) {
    buttons.push({ id: id, x: x, y: y, w: w, h: h });
    ctx.save();
    ctx.fillStyle = color;
    roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(42,33,30,0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#2f2b30';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 17px sans-serif';
    ctx.fillText(text, x + w / 2, y + h / 2 + 1);
    ctx.restore();
  }

  function handleButtonTap(x, y) {
    for (var i = buttons.length - 1; i >= 0; i--) {
      var b = buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (b.id === 'start') requestStartFlow();
        else if (b.id === 'restart') showDifficultySelect();
        else if (b.id === 'difficulty_easy') startGame('easy');
        else if (b.id === 'difficulty_medium') startGame('medium');
        else if (b.id === 'board') {
          boardDifficulty = normalizeDifficulty(currentDifficulty);
          screen = 'board';
        }
        else if (b.id === 'board_easy') {
          boardDifficulty = 'easy';
          screen = 'board';
        }
        else if (b.id === 'board_medium') {
          boardDifficulty = 'medium';
          screen = 'board';
        }
        else if (b.id === 'collection') screen = 'collection';
        else if (b.id === 'home') showHome();
        else if (b.id === 'share') shareScore();
        return;
      }
    }
  }

  function shareScore() {
    if (wxApi.shareAppMessage) {
      wxApi.shareAppMessage({
        title: '我家窗台猫刚拿了 ' + state.score + ' 分',
        query: 'from=score&score=' + state.score
      });
    }
  }

  function burst(x, y, color, count) {
    for (var i = 0; i < count; i++) {
      particles.push({
        x: x,
        y: y,
        vx: (Math.random() - 0.5) * 180,
        vy: -60 - Math.random() * 120,
        life: 0.42 + Math.random() * 0.28,
        max: 0.7,
        size: 2 + Math.random() * 3,
        color: color
      });
    }
  }

  function pushFloat(text, x, y, color) {
    if (!state || !state.floating) return;
    state.floating.push({ text: text, x: x, y: y, color: color, life: 0.8, max: 0.8 });
  }

  function drawHeart(x, y, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(8, 15);
    ctx.bezierCurveTo(-9, 4, -1, -8, 8, 0);
    ctx.bezierCurveTo(17, -8, 25, 4, 8, 15);
    ctx.fill();
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function shade(hex, percent) {
    var num = parseInt(hex.slice(1), 16);
    var amt = Math.round(2.55 * percent);
    var r = Math.max(0, Math.min(255, (num >> 16) + amt));
    var g = Math.max(0, Math.min(255, (num >> 8 & 0x00ff) + amt));
    var b = Math.max(0, Math.min(255, (num & 0x0000ff) + amt));
    return '#' + (0x1000000 + r * 0x10000 + g * 0x100 + b).toString(16).slice(1);
  }

  function initWeatherBits() {
    weatherBits = [];
    var weather = getWeather();
    var count = weather.key === 'night' ? 22 : 48;
    for (var i = 0; i < count; i++) {
      weatherBits.push({
        x: Math.random() * VIEW.w,
        y: Math.random() * VIEW.h,
        len: weather.key === 'night' ? 1.5 + Math.random() * 2 : 12 + Math.random() * 24
      });
    }
  }

  function readStats() {
    return readStorage(STORAGE.stats, {
      games: 0,
      bestCombo: 0,
      tenComboCount: 0,
      rainNoMistake: false,
      humanEgg: !!readStorage(STORAGE.egg, false),
      typhoonNoDamageWeek: ''
    });
  }

  function writeStats(stats) {
    writeStorage(STORAGE.stats, stats);
  }

  function unlockAchievements(stats) {
    var collection = readStorage(STORAGE.collection, {});
    var changed = false;
    for (var i = 0; i < ACHIEVEMENTS.length; i++) {
      var a = ACHIEVEMENTS[i];
      if (!collection[a.key] && a.test(stats)) {
        collection[a.key] = true;
        changed = true;
      }
    }
    if (changed) writeStorage(STORAGE.collection, collection);
  }

  function updateBoard(score) {
    var difficulty = normalizeDifficulty(currentDifficulty);
    var board = readBoard(difficulty);
    var name = player && player.name ? player.name : '窗边小猫';
    var playerId = player && (player.openid || player.unionid || player.localId || player.id) ? (player.openid || player.unionid || player.localId || player.id) : '';
    board.push({ name: name, playerId: playerId, score: score, time: Date.now(), difficulty: difficulty });
    board.sort(function (a, b) { return b.score - a.score; });
    writeStorage(getBoardKey(difficulty), board.slice(0, 3));
  }

  function readBoard(difficulty) {
    difficulty = normalizeDifficulty(difficulty);
    var week = getWeekKey();
    var weekKey = getWeekStorageKey(difficulty);
    var boardKey = getBoardKey(difficulty);
    if (readStorage(weekKey, '') !== week) {
      writeStorage(weekKey, week);
      writeStorage(boardKey, getSeedBoard(difficulty));
    }
    return readStorage(boardKey, []);
  }

  function getRankText(score) {
    var board = readBoard(currentDifficulty).slice();
    board.push({ name: 'tmp', score: score });
    board.sort(function (a, b) { return b.score - a.score; });
    for (var i = 0; i < board.length; i++) {
      if (board[i].name === 'tmp') return String(i + 1);
    }
    return '3+';
  }

  function normalizeDifficulty(difficulty) {
    return difficulty === 'medium' ? 'medium' : 'easy';
  }

  function getDifficultyLabel(difficulty) {
    return normalizeDifficulty(difficulty) === 'medium' ? '中等' : '简易';
  }

  function getBestKey(difficulty) {
    return normalizeDifficulty(difficulty) === 'medium' ? STORAGE.bestMedium : STORAGE.bestEasy;
  }

  function getBoardKey(difficulty) {
    return normalizeDifficulty(difficulty) === 'medium' ? STORAGE.boardMedium : STORAGE.boardEasy;
  }

  function getWeekStorageKey(difficulty) {
    return normalizeDifficulty(difficulty) === 'medium' ? STORAGE.weekMedium : STORAGE.weekEasy;
  }

  function getSeedBoard(difficulty) {
    if (normalizeDifficulty(difficulty) === 'medium') {
      return [
        { name: '雨夜小爪', score: 218, time: Date.now() - 3000, difficulty: 'medium' },
        { name: '窗外猎手', score: 176, time: Date.now() - 2000, difficulty: 'medium' },
        { name: '勇敢奶牛', score: 132, time: Date.now() - 1000, difficulty: 'medium' }
      ];
    }
    return [
      { name: '三楼狸花', score: 168, time: Date.now() - 3000, difficulty: 'easy' },
      { name: '隔壁橘猫', score: 126, time: Date.now() - 2000, difficulty: 'easy' },
      { name: '楼下奶牛', score: 88, time: Date.now() - 1000, difficulty: 'easy' }
    ];
  }

  function getWeekKey() {
    var now = new Date();
    var first = new Date(now.getFullYear(), 0, 1);
    var days = Math.floor((now - first) / 86400000);
    return now.getFullYear() + '-W' + Math.ceil((days + first.getDay() + 1) / 7);
  }

  function readStorage(key, fallback) {
    try {
      var value = wxApi.getStorageSync(key);
      return value === undefined || value === '' ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      wxApi.setStorageSync(key, value);
    } catch (error) {}
  }

  function vibrate() {
    if (wxApi.vibrateShort) {
      try {
        wxApi.vibrateShort({ type: 'light' });
      } catch (error) {}
    }
  }

  return {
    onTouchStart: function (event) {
      handleTouchStart(getPoint(event));
    },
    onTouchMove: function (event) {
      handleTouchMove(getPoint(event));
    },
    onTouchEnd: function (event) {
      handleTouchEnd(getPoint(event));
    },
    resize: resize,
    restart: startGame,
    showHome: showHome
  };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { createWindowCatGame: createWindowCatGame };
  }

  if (typeof wx !== 'undefined' && wx.createCanvas) {
    createWindowCatGame();
  }
})();
