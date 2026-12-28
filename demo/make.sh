# ./reel demo: four generated clips, a track and an edit list, so the timeline has something in it
set -e; cd "$(dirname "$0")/.."; V=videos/demo; mkdir -p $V/library
[ ! -f $V/montage.json ] || { echo "The demo is already there. Open it: ./reel open demo"; exit 0; }
g(){ [ -f "$V/library/$1.mp4" ] || ffmpeg -v error -y -f lavfi -i "$2" -t 8 -vf "$3format=yuv420p" -c:v libx264 -preset veryfast "$V/library/$1.mp4"; }
echo "making four clips"
g colours "gradients=s=1080x1920:r=30:c0=0xff3d86:c1=0x1b1140:c2=0xffcf6b:n=3:speed=0.03:seed=5" ""
g cells "life=s=135x240:r=15:mold=10:ratio=0.12:seed=4:life_color=#7dffb0:death_color=#15324a" "scale=1080:1920:flags=neighbor,"
g fractal "mandelbrot=s=540x960:r=30:end_scale=0.02:maxiter=500" "scale=1080:1920,hue=h=150:s=0.75,"
g spiral "gradients=s=1080x1920:r=30:type=spiral:c0=0x0b1026:c1=0x3a5bff:c2=0x7dffb0:c3=0x0b1026:n=4:speed=0.05:seed=9" ""
./reel library demo; ./reel music demo; node edit.mjs demo < demo/cut.txt
echo "Now run: ./reel open demo"
