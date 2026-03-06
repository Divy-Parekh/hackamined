import pandas as pd
from typing import List, Dict, Any

def calculate_matrix(items_data: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Calculates Contribution Margin, categorizes items into BCG matrix quadrants,
    and returns a summary.
    """
    if not items_data:
        return {"quadrants": {}, "summary": {}}

    df = pd.DataFrame(items_data)
    
    # Calculate Contribution Margin
    df['contribution_margin'] = df['selling_price'] - df['cogs']
    
    # Calculate thresholds for classification
    avg_margin = df['contribution_margin'].mean()
    avg_volume = df['sales_count'].mean()
    
    def classify(row):
        margin = row['contribution_margin']
        volume = row['sales_count']
        
        if margin >= avg_margin and volume >= avg_volume:
            return 'Star'
        elif margin >= avg_margin and volume < avg_volume:
            return 'Puzzle'
        elif margin < avg_margin and volume >= avg_volume:
            return 'Plowhorse'
        else:
            return 'Dog'
            
    df['matrix_quadrant'] = df.apply(classify, axis=1)
    
    # Prepare result
    results = df.to_dict(orient='records')
    matrix_snapshot = {
        "Stars": df[df['matrix_quadrant'] == 'Star'].to_dict(orient='records'),
        "Puzzles": df[df['matrix_quadrant'] == 'Puzzle'].to_dict(orient='records'),
        "Plowhorses": df[df['matrix_quadrant'] == 'Plowhorse'].to_dict(orient='records'),
        "Dogs": df[df['matrix_quadrant'] == 'Dog'].to_dict(orient='records'),
    }
    
    return {
        "processed_items": results,
        "matrix_snapshot": matrix_snapshot,
        "avg_margin": avg_margin,
        "avg_volume": avg_volume
    }
