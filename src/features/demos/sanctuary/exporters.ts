import * as THREE from 'three'
import { BIOME_PALETTES } from './presets'
import type { SanctuaryBiome } from './types'

function triggerDownload(blob: Blob, filename: string): void {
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
 * Exports the floating sanctuary island assembly to binary .glb.
 * Temporarily swaps custom water/waterfall ShaderMaterials to PBR MeshPhysicalMaterial
 * so external glTF viewers and Blender render translucent water cleanly.
 */
export async function exportSanctuaryToGLB(
  root: THREE.Object3D,
  biome: SanctuaryBiome,
  filename = 'sky-sanctuary.glb',
): Promise<void> {
  const palette = BIOME_PALETTES[biome]
  const swapped = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>()
  const hiddenPoints: THREE.Points[] = []

  const waterFallbackMat = new THREE.MeshPhysicalMaterial({
    color: palette.waterShallowHex,
    roughness: 0.14,
    metalness: 0.05,
    transparent: true,
    opacity: 0.82,
  })

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.ShaderMaterial) {
      swapped.set(obj, obj.material)
      obj.material = waterFallbackMat
    } else if (obj instanceof THREE.Points && obj.visible) {
      obj.visible = false
      hiddenPoints.push(obj)
    }
  })

  try {
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
    const exporter = new GLTFExporter()
    const output = await exporter.parseAsync(root, {
      binary: true,
      onlyVisible: true,
    })

    if (output instanceof ArrayBuffer) {
      triggerDownload(new Blob([output], { type: 'model/gltf-binary' }), filename)
    } else {
      triggerDownload(
        new Blob([JSON.stringify(output, null, 2)], { type: 'model/gltf+json' }),
        filename.replace(/\.glb$/, '.gltf'),
      )
    }
  } finally {
    for (const [mesh, original] of swapped.entries()) {
      mesh.material = original
    }
    for (const pts of hiddenPoints) {
      pts.visible = true
    }
    waterFallbackMat.dispose()
  }
}

export function exportSanctuaryScreenshot(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  filename = 'sky-sanctuary.png',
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
