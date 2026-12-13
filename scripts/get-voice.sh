set -e
mkdir -p bin vtmp
EXTRA=""
case "$RUNNER_OS" in
  Windows) gh release download 2023.11.14-2 -R rhasspy/piper -p "piper_windows_amd64.zip" -D vtmp; 7z x vtmp/piper_windows_amd64.zip -obin -y > /dev/null;;
  Linux) gh release download 2023.11.14-2 -R rhasspy/piper -p "piper_linux_x86_64.tar.gz" -D vtmp; tar xzf vtmp/piper_linux_x86_64.tar.gz -C bin;;
  macOS) gh release download 2023.11.14-2 -R rhasspy/piper -p "piper_macos_x64.tar.gz" -D vtmp; tar xzf vtmp/piper_macos_x64.tar.gz -C bin; EXTRA="-DGGML_METAL_EMBED_LIBRARY=ON";;
esac
git clone --depth 1 https://github.com/ggml-org/whisper.cpp
cmake -S whisper.cpp -B wb -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_TESTS=OFF $EXTRA
cmake --build wb --config Release --target whisper-cli -j4
cp "$(find wb \( -name whisper-cli -o -name whisper-cli.exe \) -type f | head -1)" bin/
chmod +x bin/whisper-cli* bin/piper/piper* 2>/dev/null || true
