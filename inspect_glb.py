import struct
import json
import os

def inspect_glb(file_path):
    print(f"Reading {file_path}...")
    if not os.path.exists(file_path):
        print("File does not exist")
        return
    with open(file_path, 'rb') as f:
        header = f.read(12)
        if len(header) < 12:
            print("Invalid GLB header")
            return
        magic, version, length = struct.unpack('<4sII', header)
        if magic != b'glTF':
            print("Not a glTF binary file")
            return
        
        chunk_header = f.read(8)
        if len(chunk_header) < 8:
            print("Invalid chunk header")
            return
        chunk_length, chunk_type = struct.unpack('<II', chunk_header)
        if chunk_type != 0x4E4F534A: # 'JSON'
            print("First chunk is not JSON")
            return
            
        json_data = f.read(chunk_length)
        gltf = json.loads(json_data.decode('utf-8'))
        
        print("\n--- GLTF Animations ---")
        animations = gltf.get('animations', [])
        if not animations:
            print("No animations found.")
        else:
            for idx, anim in enumerate(animations):
                name = anim.get('name', f'Unnamed {idx}')
                print(f"Animation {idx}: {name}")

if __name__ == '__main__':
    inspect_glb('Character Soldier.glb')
