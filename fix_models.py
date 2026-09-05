import sys

with open('src/App.tsx', 'r') as f:
    content = f.read()

import re

server_pattern = r'function ServerRackModel\(\{.*?\}\)\s*\{.*?return \(\s*<group scale=\{isActive \? 1\.5 : 1\}>\s*<primitive object=\{clonedScene\} />\s*</group>\s*\);\s*\}'
server_replace = """function ServerRackModel({
  hovered,
  color,
  isActive,
}: {
  hovered: boolean;
  color: string;
  isActive: boolean;
}) {
  return (
    <group scale={isActive ? 1.5 : 1}>
      <mesh>
        <boxGeometry args={[1.5, 3.0, 1.5]} />
        <meshStandardMaterial 
          color="#0f172a"
          emissive={hovered || isActive ? new THREE.Color(color) : new THREE.Color(0x000000)}
          emissiveIntensity={hovered || isActive ? 3.4 : 0}
        />
      </mesh>
    </group>
  );
}"""
content = re.sub(server_pattern, server_replace, content, flags=re.DOTALL)


laptop_pattern = r'function FallingLaptop\(\{ onBoot \}: \{ onBoot: \(\) => void \}\)\s*\{.*?return \(\s*<group ref=\{laptopRef\}.*?<primitive object=\{clonedScene\} />\s*</group>\s*\);\s*\}'
laptop_replace = """function FallingLaptop({ onBoot }: { onBoot: () => void }) {
  const laptopRef = useRef<THREE.Group>(null);
  const [hovered, setHover] = useState(false);

  useEffect(() => {
    if (!laptopRef.current) return;
    if (prefersReducedMotion) {
      laptopRef.current.position.set(0, 0, 0);
      return;
    }
    laptopRef.current.position.set(0, 20, 0);
    gsap.to(laptopRef.current.position, {
      y: 0,
      duration: 2,
      ease: 'bounce.out',
      delay: 0.5,
    });
    gsap.to(laptopRef.current.rotation, {
      x: Math.PI * 2,
      y: Math.PI * 4,
      duration: 2.5,
      ease: 'power2.out',
    });
  }, []);

  return (
    <group
      ref={laptopRef}
      onClick={(e) => {
        e.stopPropagation();
        onBoot();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHover(false);
        document.body.style.cursor = 'auto';
      }}
    >
      <mesh>
        <boxGeometry args={[2.5, 0.2, 1.8]} />
        <meshStandardMaterial 
          color="#1e293b"
          emissive={hovered ? new THREE.Color('#F59E0B') : new THREE.Color(0x000000)}
          emissiveIntensity={hovered ? 3.4 : 0}
        />
      </mesh>
    </group>
  );
}"""
content = re.sub(laptop_pattern, laptop_replace, content, flags=re.DOTALL)

with open('src/App.tsx', 'w') as f:
    f.write(content)

print("Replaced GLTF models with basic primitives.")
