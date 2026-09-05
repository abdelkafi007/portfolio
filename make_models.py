import trimesh

server = trimesh.creation.box(extents=[1.5, 3.0, 1.5])
server.visual.face_colors = [15, 23, 42, 255]
server.export('public/server.glb')

laptop = trimesh.creation.box(extents=[2.0, 0.1, 1.5])
laptop.visual.face_colors = [50, 50, 50, 255]
laptop.export('public/laptop.glb')
