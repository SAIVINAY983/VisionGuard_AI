# Manual Annotation Guidelines (12-Class Construction-PPE Taxonomy)

## 1. Preserved Class IDs & Labels

| ID | Class Name | Description |
| ---: | --- | --- |
| 0 | `helmet` | Safety hard hat worn on head |
| 1 | `gloves` | Work/protective gloves worn on hands |
| 2 | `vest` | High-visibility safety vest worn on torso |
| 3 | `boots` | Protective work boots/safety footwear |
| 4 | `goggles` | Safety glasses/goggles worn over eyes |
| 5 | `Person` | Full or partially visible human worker/person |
| 6 | `no_helmet` | **Clearly visible** bare head (or non-safety cap) without a hard hat |
| 7 | `no_goggle` | **Clearly visible** face/eyes without safety glasses/goggles |
| 8 | `no_gloves` | **Clearly visible** bare hands without protective gloves |
| 9 | `no_boots` | **Clearly visible** non-safety footwear (sneakers/sandals) or bare feet |
| 10 | `forklift` | Industrial forklift vehicle |
| 11 | `no_vest` | **Clearly visible** torso/shirt without a high-visibility safety vest |

## 2. Critical Annotation Rules

1. **Tight Bounding Boxes**: Draw boxes tightly around each object.
2. **Occlusion Rule (Prevent False Positives)**: Only label `no_helmet`, `no_vest`, `no_goggle`, `no_gloves`, or `no_boots` when the corresponding body part is **clearly visible**. Do **not** label occluded or out-of-frame body parts as missing PPE.
3. **Human Verification**: All bounding boxes must be manually drawn or reviewed/corrected by the human annotator. Never treat unreviewed model predictions as ground truth.
4. **Partial Annotation Disclosure**: If you choose to annotate only a subset of classes (e.g., `Person`, `helmet`, `vest`, `no_helmet`, `no_vest`), independent evaluation in Step 5.4 will be restricted strictly to those annotated classes.

## 3. Label Studio XML Configuration

```xml
<View>
  <Image name="image" value="$image"/>
  <RectangleLabels name="label" toName="image">
    <Label value="helmet" background="#2ecc71"/>
    <Label value="gloves" background="#3498db"/>
    <Label value="vest" background="#f1c40f"/>
    <Label value="boots" background="#1abc9c"/>
    <Label value="goggles" background="#9b59b6"/>
    <Label value="Person" background="#e67e22"/>
    <Label value="no_helmet" background="#e74c3c"/>
    <Label value="no_goggle" background="#d35400"/>
    <Label value="no_gloves" background="#c0392b"/>
    <Label value="no_boots" background="#7f1d1d"/>
    <Label value="forklift" background="#00bcd4"/>
    <Label value="no_vest" background="#b91c1c"/>
  </RectangleLabels>
</View>
```
