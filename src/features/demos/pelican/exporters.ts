import type * as THREE from 'three'

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 1000)
}

/**
 * Exports the articulated Pelican + Beach Cruiser 3D model to binary .glb.
 */
export async function exportPelicanToGLB(
  pelicanRigRoot: THREE.Object3D,
  filename = 'pelican-beach-cruiser.glb',
): Promise<void> {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
  const exporter = new GLTFExporter()
  const output = await exporter.parseAsync(pelicanRigRoot, {
    binary: true,
    onlyVisible: true,
  })
  if (output instanceof ArrayBuffer) {
    downloadBlob(new Blob([output], { type: 'model/gltf-binary' }), filename)
  } else {
    downloadBlob(
      new Blob([JSON.stringify(output, null, 2)], { type: 'model/gltf+json' }),
      filename.replace(/\.glb$/, '.gltf'),
    )
  }
}

export function exportPelicanScreenshot(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  filename = 'pelican-beach-ride.png',
): void {
  renderer.render(scene, camera)
  const dataUrl = renderer.domElement.toDataURL('image/png')
  const link = document.createElement('a')
  link.href = dataUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
}
