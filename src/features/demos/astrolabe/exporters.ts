import * as THREE from 'three'
import { MATERIAL_FINISHES } from './presets'
import type { AstrolabeMaterialFinish } from './types'

function triggerBlobDownload(blob: Blob, filename: string): void {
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
 * Exports the generated 3D assembly to binary .glb.
 * Temporarily swaps custom ShaderMaterials (which glTF does not natively serialize)
 * for compatible emissive MeshStandardMaterials so the exported GLB opens cleanly everywhere.
 */
export async function exportAssemblyToGLB(
  root: THREE.Object3D,
  finish: AstrolabeMaterialFinish,
  filename = 'celestial-astrolabe.glb',
): Promise<void> {
  const palette = MATERIAL_FINISHES[finish]
  const swapped = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>()
  const fallbackMat = new THREE.MeshStandardMaterial({
    color: palette.coreCoolHex,
    emissive: palette.coreHotHex,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.1,
  })

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.ShaderMaterial) {
      swapped.set(obj, obj.material)
      obj.material = fallbackMat
    }
  })

  try {
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
    const exporter = new GLTFExporter()
    const buffer = await exporter.parseAsync(root, {
      binary: true,
      onlyVisible: true,
      embedImages: true,
    })

    if (buffer instanceof ArrayBuffer) {
      triggerBlobDownload(new Blob([buffer], { type: 'model/gltf-binary' }), filename)
    } else {
      const json = JSON.stringify(buffer, null, 2)
      triggerBlobDownload(
        new Blob([json], { type: 'model/gltf+json' }),
        filename.replace(/\.glb$/, '.gltf'),
      )
    }
  } finally {
    for (const [mesh, originalMat] of swapped.entries()) {
      mesh.material = originalMat
    }
    fallbackMat.dispose()
  }
}

/**
 * Exports the generated 3D assembly to binary .stl (3D-printing compatible mesh).
 */
export async function exportAssemblyToSTL(
  root: THREE.Object3D,
  filename = 'celestial-astrolabe.stl',
): Promise<void> {
  const { STLExporter } = await import('three/examples/jsm/exporters/STLExporter.js')
  const exporter = new STLExporter()
  const result = exporter.parse(root, { binary: true })
  const buffer = result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength)
  triggerBlobDownload(new Blob([buffer], { type: 'application/octet-stream' }), filename)
}

/**
 * Renders one fresh frame and downloads a PNG snapshot of the WebGL viewport.
 */
export function exportViewportScreenshot(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  filename = 'celestial-astrolabe.png',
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
