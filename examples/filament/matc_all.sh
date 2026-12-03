#!/bin/bash
# Recompile Filament material files for WebGPU (WGSL).
# Use matc from the Linux release package (filament-v1.81.0-linux.tgz), which is built
# with WebGPU support. On Windows, run this script from WSL.
# usage: MATC=/path/to/matc ./matc_all.sh
set -e
MATC="${MATC:-matc}"
cd "$(dirname "$0")"
for e in triangle cube square texture teapot primitive; do
    "$MATC" -a webgpu -o "$e/$e.filamat" "$e/$e.mat"
done
