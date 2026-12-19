#!/usr/bin/env bash
# 刷题宝典 · 安装桌面图标（Linux 版）
#
# 在终端输入以下命令，回车即可安装桌面快捷方式：
#     bash 安装桌面图标linux版.sh
# 提示缺少 Node.js 时，先执行：sudo apt update && sudo apt install -y nodejs
# 终端打开方法：在本文件所在文件夹空白处右键 → 在终端打开。

cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "未检测到 Node.js，请先执行：sudo apt update && sudo apt install -y nodejs"
  exit 1
fi
node desktop/install-linux.mjs --install
echo "安装完成：双击桌面「刷题宝典」图标；首次提示不受信任时，右键图标 → 允许启动。"
