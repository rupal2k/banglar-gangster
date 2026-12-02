// Only the parts of Babylon the prototype uses. Importing '@babylonjs/core' itself pulls in the whole
// library (7 MB); these deep paths keep the bundle small. The non-.pure paths register their side effects.
export { Engine } from '@babylonjs/core/Engines/engine';
export { Scene } from '@babylonjs/core/scene';
export { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
export { Vector3, Vector4, Quaternion } from '@babylonjs/core/Maths/math.vector';
export { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
export { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
export { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
export { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
export { Texture } from '@babylonjs/core/Materials/Textures/texture';
export { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
export { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
export { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import '@babylonjs/core/Layers/effectLayerSceneComponent';
export { Mesh } from '@babylonjs/core/Meshes/mesh';
export { TransformNode } from '@babylonjs/core/Meshes/transformNode';
export { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
export { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
export { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
export { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
export { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
export { CreateLineSystem } from '@babylonjs/core/Meshes/Builders/linesBuilder';
export { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
export { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
export { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
export { PhysicsCharacterController, CharacterSupportedState } from '@babylonjs/core/Physics/v2/characterController';
export { PhysicsEngine as PhysicsEngineV2 } from '@babylonjs/core/Physics/v2/physicsEngine';
export { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import '@babylonjs/core/Physics/v2/physicsEngineComponent';
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent'; // scene.enablePhysics / getPhysicsEngine
export { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder';
export { CreateRibbon } from '@babylonjs/core/Meshes/Builders/ribbonBuilder';
export { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import '@babylonjs/core/Meshes/instancedMesh';
