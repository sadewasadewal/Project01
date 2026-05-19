export const MAP_GRID_SIZE = 40; // 40x40 grid
export const WALL_HEIGHT = 2;
export const SCALE = 1;

export const THEMES = [
  { 
    id: 'scifi', 
    name: 'Sci-Fi Station', 
    prompt: "A two-story space station. Floor 1 has a large central docking bay with crates (tables) and control terminals (tables), connected to a security checkpoint with reinforced doors. Floor 2 has the captain's quarters with a desk and chair, and a medical bay with examination beds (tables)." 
  },
  { 
    id: 'office', 
    name: 'Corporate HQ', 
    prompt: "A modern two-story office. Ground floor: A grand lobby with a reception desk (table) and waiting area chairs, leading to a large cafeteria with many dining tables. Floor 2: A conference room with a massive central table and chairs, surrounded by glass windows, and private executive offices with desks." 
  },
  { 
    id: 'museum', 
    name: 'Art Museum', 
    prompt: "A classical art museum. The main hall features benches (chairs) for viewing. To the north, a gallery displays statues on pedestals (tables). Large glass windows line the east wall overlooking the garden." 
  },
  { 
    id: 'mansion', 
    name: 'Luxury Mansion', 
    prompt: "A large mansion. Floor 1: Grand ballroom with large windows, a dining room with a long table and 8 chairs, and a kitchen. Floor 2: Master bedroom with a bed (table) and seating area, and a library with reading desks." 
  }
];

export const DEFAULT_PROMPT = THEMES[0].prompt;