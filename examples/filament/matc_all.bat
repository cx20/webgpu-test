REM This batch file is a batch file for recompiling Filament material files for WebGPU.
REM Note: matc must be built with WebGPU support. The matc.exe in the Windows release
REM package (filament-v1.81.0-windows.tgz) cannot emit WGSL; use matc_all.sh with the
REM Linux release (e.g. via WSL) instead.

SET EXAMPLES=triangle cube square texture teapot primitive
FOR %%a IN (%EXAMPLES%) DO (
	matc -a webgpu -o %%a\%%a.filamat %%a\%%a.mat
)
