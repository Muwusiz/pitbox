/** Servo sizes, added in schema version 6. */

/** The schema version that added them. */
export const SERVO_SIZE_ADDED = 6;

/** Stored as shown, smallest first. */
export const SERVO_SIZES = ['Micro', 'Mini', 'Shorty', 'Standard', 'Tall boy', '1/5th'] as const;

/**
 * Sizes that arrived from other phones before this one could store them. They
 * are in the history, where the newest one counts.
 */
export const FILL_SERVO_SIZES_SQL = `
  UPDATE servos SET size = (
    SELECT json_extract(new_value, '$.size') FROM history
    WHERE target = 'servo' AND target_id = servos.id
      AND CASE WHEN json_valid(new_value) THEN json_type(new_value, '$.size') END IS NOT NULL
    ORDER BY changed_at DESC, id DESC LIMIT 1
  ) WHERE size IS NULL;
`;
