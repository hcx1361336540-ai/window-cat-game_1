var windowCat = require('../../game.js');

Page({
  data: {},

  onReady: function () {
    this.initGameCanvas();
  },

  onUnload: function () {
    this.game = null;
  },

  initGameCanvas: function () {
    var self = this;
    wx.createSelectorQuery()
      .in(this)
      .select('#gameCanvas')
      .fields({ node: true, size: true })
      .exec(function (res) {
        if (!res || !res[0] || !res[0].node) return;

        self.game = windowCat.createWindowCatGame({
          canvas: res[0].node,
          wxApi: wx,
          externalInput: true
        });
      });
  },

  onTouchStart: function (event) {
    if (this.game) this.game.onTouchStart(event);
  },

  onTouchMove: function (event) {
    if (this.game) this.game.onTouchMove(event);
  },

  onTouchEnd: function (event) {
    if (this.game) this.game.onTouchEnd(event);
  },

  onShareAppMessage: function () {
    return {
      title: 'Window Cat',
      path: '/pages/index/index'
    };
  }
});
