# Merry Christmas · 圣诞祝福树

每个人有一棵可以换装的 3D 圣诞树。树主分享专属网页链接或二维码，好友可以选一根树枝挂上贺卡。访客可以看到挂卡数量，正文和图片仅树主可读。

## 打开交互小样

在仓库根目录运行 `python -m http.server 8080 --bind 127.0.0.1`，在支持 WebGL 的浏览器打开 [本地交互小样](http://127.0.0.1:8080/preview/)。拖动转树，手机可用双指捏合缩放，电脑可用滚轮。右上角「操作」可以切换雪夜或壁炉、播放音乐和模拟挂卡。雪夜打开后会落雪，地面和枝簇逐渐覆雪。

小样中的贺卡保存在当前浏览器。完整网页模式支持跨设备挂卡，每张卡可带照片、GIF 和 Emoji。

如需独立静态包，运行 `python scripts/package_web_preview.py`，解压 `.local/cloud-preview/christmas-tree-demo.zip` 后即可托管。

## 带后端的网页版本

前后端和 D1 数据迁移位于 [web](web/)。以下为 Windows PowerShell 命令，需要 Python 3.10 或更新版本以及 Node.js 24。

```powershell
npm install --prefix .local/cloud-tools --save-exact wrangler@4.172.0 qrcode-generator@2.0.4
python scripts/build_cloud_site.py
$wrangler = '.local/cloud-tools/node_modules/.bin/wrangler.cmd'
& $wrangler d1 migrations apply DB --local --config web/wrangler.jsonc
& $wrangler dev --local --config web/wrangler.jsonc
```

开发服务器启动后打开 [本地网页版](http://127.0.0.1:8787/)。建树后保存管理密钥，以便换设备恢复树。公开分享链接只包含树的标识。

自行部署时，在自己的 Cloudflare 账户创建 D1 数据库，用 `python scripts/configure_cloud_deploy.py <D1数据库ID>` 生成发布配置。对生成的 `.local/cloud-release/wrangler.json` 执行 D1 远程迁移后部署 Worker。请在目标微信网络上验证公开分享入口。

## 原生小程序小样

[项目配置](project.config.json) 使用游客 AppID。微信开发者工具验证需要可用 AppID，原生小程序尚未发布。

## 许可证

本项目的原创代码、文档、图标和合成音轨采用 [MIT 许可证](LICENSE)。《铃儿响叮当》的音乐盒音轨由 [生成脚本](scripts/make_music.py) 合成。二维码库的版权及许可见 [第三方声明](web/THIRD_PARTY_NOTICES.txt)。
