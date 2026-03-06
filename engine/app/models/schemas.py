from pydantic import BaseModel, Field
from typing import List

class AnalyzeRequest(BaseModel):
    restaurantId: str = Field(..., alias="restaurantId")

class AnalyzeResponse(BaseModel):
    status: str
    message: str

class MenuItemData(BaseModel):
    id: str
    name: str
    selling_price: float
    cogs: float
    sales_count: int
    category: str

class UpsellRule(BaseModel):
    trigger_item_id: str
    suggest_item_id: str
    expected_margin_boost: float
    reasoning: str
