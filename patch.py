import sys

with open('src/App.tsx', 'r') as f:
    content = f.read()

# 1. Update emissiveIntensity
content = content.replace('child.material.emissiveIntensity = 4.0; // Increased for Bloom', 'child.material.emissiveIntensity = 3.4; // Increased for Bloom')

# 2. ServerNode logic
old_server_node = """function ServerNode({
  position,
  color = '#DC2626',
  label,
  onClick,
  isActive,
}: {
  position: [number, number, number];
  color?: string;
  label: string;
  onClick: () => void;
  isActive: boolean;
}) {
  const [hovered, setHover] = useState(false);
  const meshRef = useRef<THREE.Group>(null);
  const basePos = useMemo(() => new THREE.Vector3(...position), [position]);

  useEffect(() => {
    return () => {
      if (hovered) document.body.style.cursor = 'auto';
    };
  }, []);

  useFrame((state) => {
    if (meshRef.current) {
      const targetPos = new THREE.Vector3().copy(basePos);

      if (isActive) {
        targetPos.set(-4, 2, 16);
      } else if (!prefersReducedMotion) {
        targetPos.y = basePos.y + Math.sin(state.clock.elapsedTime * 2 + basePos.x) * 0.1;
      }

      meshRef.current.position.lerp(targetPos, 0.05);

      const targetRotation = isActive ? Math.PI / 6 : 0;
      meshRef.current.rotation.y += (targetRotation - meshRef.current.rotation.y) * 0.05;
    }
  });

  return (
    <group position={position} ref={meshRef}>"""

new_server_node = """function ServerNode({
  position,
  color = '#DC2626',
  label,
  onClick,
  isActive,
}: {
  position: [number, number, number];
  color?: string;
  label: string;
  onClick: () => void;
  isActive: boolean;
}) {
  const [hovered, setHover] = useState(false);
  const meshRef = useRef<THREE.Group>(null);
  const basePos = useMemo(() => new THREE.Vector3(...position), [position]);
  const { camera } = useThree();

  const activeTargetRef = useRef<{ position: THREE.Vector3; facing: THREE.Vector3 } | null>(
    null,
  );

  useEffect(() => {
    if (isActive) {
      const { ndcX, ndcY, distance } = ACTIVE_NODE_SCREEN_TARGET;
      activeTargetRef.current = {
        position: screenRelativeWorldPosition(camera, ndcX, ndcY, distance),
        facing: camera.position.clone(),
      };
    } else {
      activeTargetRef.current = null;
    }
  }, [isActive, camera]);

  useEffect(() => {
    return () => {
      if (hovered) document.body.style.cursor = 'auto';
    };
  }, []);

  useFrame((state) => {
    if (!meshRef.current) return;

    const active = isActive && activeTargetRef.current;
    const targetPos = new THREE.Vector3().copy(basePos);

    if (active) {
      targetPos.copy(activeTargetRef.current!.position);
    } else if (!isActive && !prefersReducedMotion) {
      targetPos.y = basePos.y + Math.sin(state.clock.elapsedTime * 2 + basePos.x) * 0.1;
    }

    meshRef.current.position.lerp(targetPos, 0.05);

    const targetRotationY = active
      ? Math.atan2(
          activeTargetRef.current!.facing.x - meshRef.current.position.x,
          activeTargetRef.current!.facing.z - meshRef.current.position.z,
        )
      : 0;
    meshRef.current.rotation.y += (targetRotationY - meshRef.current.rotation.y) * 0.05;
  });

  return (
    <group position={position} ref={meshRef}>"""

content = content.replace(old_server_node, new_server_node)

# 3. Bloom intensity
content = content.replace('intensity={1.5}', 'intensity={1.275}')

# 4. Bandit writeups
old_cert = """  certifications: {
    id: 'security_certs',
    title: 'Certifications & Training',
    description:
      'Continuously upgrading my knowledge through hands-on labs and certifications. Currently tackling TryHackMe and HackTheBox machines to hone my skills in real-world scenarios.',
    stack: ['TryHackMe', 'HackTheBox', 'CTF'],
    position: [8, 0, -8],
    label: 'CERTIFICATIONS_DB',
    color: '#10B981',
  },"""

new_bandit = """  bandit_writeups: {
    id: 'bandit_writeups',
    title: 'OverTheWire: Bandit Writeups',
    description:
      'Detailed writeups and walkthroughs for the OverTheWire Bandit wargame. This project demonstrates my practical understanding of Linux command-line tools, file permissions, and basic scripting used in security challenges.',
    stack: ['Linux', 'Bash', 'CTF', 'Security'],
    link: 'https://github.com/abdelkafi007/OverTheWire-Bandit-Writeups',
    position: [8, 0, -8],
    label: 'BANDIT_WRITEUPS',
    color: '#10B981',
  },"""

content = content.replace(old_cert, new_bandit)

with open('src/App.tsx', 'w') as f:
    f.write(content)

print("Patch applied successfully.")
