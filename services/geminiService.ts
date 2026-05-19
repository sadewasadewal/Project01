import { GoogleGenAI, Type, Schema } from "@google/genai";
import { MapData } from "../types";
import { MAP_GRID_SIZE } from "../constants";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const mapSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    rooms: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          name: { type: Type.STRING },
          type: { type: Type.STRING, enum: ['room', 'hallway', 'stairs', 'elevator'], description: "Use 'stairs' or 'elevator' for vertical connections." },
          floor: { type: Type.INTEGER, description: "Floor number, starting at 1. Use multiple floors for large buildings." },
          x: { type: Type.NUMBER, description: "Center X coordinate, between -20 and 20" },
          y: { type: Type.NUMBER, description: "Center Y coordinate, between -20 and 20" },
          width: { type: Type.NUMBER, description: "Width of room (min 4)" },
          height: { type: Type.NUMBER, description: "Depth/Height of room (min 4)" },
          color: { type: Type.STRING, description: "Hex color code for the room floor" },
          description: { type: Type.STRING, description: "Short visual description" },
          features: {
            type: Type.ARRAY,
            description: "List of architectural features and furniture inside the room.",
            items: {
                type: Type.OBJECT,
                properties: {
                    type: { type: Type.STRING, enum: ['door', 'window', 'table', 'chair'] },
                    x: { type: Type.NUMBER, description: "Relative X position from room center. Doors/Windows must be on edges." },
                    y: { type: Type.NUMBER, description: "Relative Y position from room center. Doors/Windows must be on edges." },
                    width: { type: Type.NUMBER, description: "Width of the object" },
                    height: { type: Type.NUMBER, description: "Depth of the object" },
                    rotation: { type: Type.NUMBER, description: "Rotation in degrees (0, 90, 180, 270)" },
                    color: { type: Type.STRING, description: "Optional hex color" }
                },
                required: ["type", "x", "y", "width", "height", "rotation"]
            }
          }
        },
        required: ["id", "name", "type", "x", "y", "width", "height", "color", "floor"],
      },
    },
  },
  required: ["rooms"],
};

export const generateMapFromText = async (prompt: string, currentMap?: MapData): Promise<MapData> => {
  try {
    let systemPrompt = `Generate a detailed multi-floor 2D floor plan layout based on this description: "${prompt}". 
      
      Requirements:
      1. If the description implies multiple levels, assign correct 'floor' numbers (1, 2, etc.).
      2. **CRITICAL**: If there are multiple floors, you MUST include 'stairs' or 'elevator' rooms on EACH floor at approximately the same (x,y) coordinates to allow navigation between them.
      3. The coordinate system is a grid from -${MAP_GRID_SIZE/2} to ${MAP_GRID_SIZE/2}.
      4. Include 'features' inside rooms (doors, windows, furniture).
      5. **Furniture Placement**: 
         - Tables should be placed logically (e.g., center of dining rooms, near walls in offices).
         - Chairs should be placed next to tables.
         - Doors should be on the edges of the room (relative x/y should match width/2 or height/2).
         - Windows should be on the edges of exterior walls.
      6. Ensure rooms overlap slightly or touch to form valid connections.
      
      Return valid JSON.`;

    if (currentMap) {
      systemPrompt = `You are an expert architect updating an existing building layout.
      
      User Request: "${prompt}"
      
      Current Layout JSON:
      ${JSON.stringify(currentMap)}

      Instructions:
      1. Update the map based on the User Request.
      2. Keep existing rooms unless the user asks to remove or change them.
      3. If adding a new floor (e.g., "add a 3rd floor"), ensure you add 'stairs' or 'elevator' on the new floor that vertically align with stairs/elevators on the floor below.
      4. Return the FULL updated JSON object containing ALL rooms (old and new).
      5. Ensure coordinate system remains consistent (-${MAP_GRID_SIZE/2} to ${MAP_GRID_SIZE/2}).
      `;
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: systemPrompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: mapSchema,
        temperature: 0.5,
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response from Gemini");
    
    const parsed = JSON.parse(text);
    return {
      rooms: parsed.rooms,
      gridSize: MAP_GRID_SIZE
    };

  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};