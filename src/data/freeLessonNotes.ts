/** Original notes for the free Data Analysis videos; readable without loading a video. */
export const FREE_LESSON_NOTES: Record<string, string[]> = {
  'data-analysis-beginners:m1/w1l1': [
    'Data analysis starts with a precise question. In our fictional shop, we ask which product brought in more revenue over three days. Revenue means money from sales before expenses; it is not profit.',
    'Our six records are: Monday, Bread, 10 units at ₦500 = ₦5,000; Monday, Milk, 4 at ₦1,500 = ₦6,000; Tuesday, Bread, 8 at ₦500 = ₦4,000; Tuesday, Milk, 6 at ₦1,500 = ₦9,000; Wednesday, Bread, 12 at ₦500 = ₦6,000; Wednesday, Milk, 5 at ₦1,500 = ₦7,500. Each row is a batch of sales, not one customer.',
    'Collect the records, check missing values and inconsistent spelling, and make sure quantities and prices are numbers. Investigate duplicates before deleting them. Never silently replace an unknown value with zero.',
    'Bread brought in ₦5,000 + ₦4,000 + ₦6,000 = ₦15,000. Milk brought in ₦6,000 + ₦9,000 + ₦7,500 = ₦22,500. Total revenue was ₦37,500. Although more bread units were sold, milk generated ₦7,500 more revenue.',
    'Explain one finding clearly: over these three days, milk generated more revenue than bread. Check costs and stock availability before making a purchasing decision. These records do not establish which product is more profitable or predict future sales.',
    'Try it: write one question about your spending, studies or sales. What records would answer it? Remember the workflow: ask, collect, clean, analyse and explain.',
  ],
  'data-analysis-beginners:m2/w2l1': [
    'Create columns A:F named Day, Product, Units, Unit price, Revenue and Payment. Put headers in row 1 and the six sales records in rows 2–7. Store prices as numbers and apply currency formatting. In E2, enter =C2*D2 and fill down to E7.',
    'The records are Monday/Bread/10/500/5000/Cash; Monday/Milk/4/1500/6000/Transfer; Tuesday/Bread/8/500/4000/Cash; Tuesday/Milk/6/1500/9000/Transfer; Wednesday/Bread/12/500/6000/Transfer; Wednesday/Milk/5/1500/7500/Cash.',
    'Select the whole table A1:F7, indicate that it has headers, and sort Revenue from largest to smallest. Revenues should be 9000, 7500, 6000, 6000, 5000, 4000. Sorting only the Revenue column would detach the amounts from their correct records.',
    'Enable filters and select Milk in the Product column. Three records remain visible. The other rows are hidden, not deleted. Clear the filter to restore all six records.',
    '=SUM(E2:E7) returns 37500, including rows hidden by a filter. To total visible rows, use =SUBTOTAL(109,E2:E7). With Milk selected it returns 22500. Clear the filter and it returns 37500. English formula names and comma separators are shown; your spreadsheet locale may use different separators.',
    'Daily totals are Monday ₦11,000, Tuesday ₦13,000 and Wednesday ₦13,500. Average daily revenue is ₦12,500. AVERAGE(E2:E7) instead returns ₦6,250: it averages six batches, not three daily totals.',
    'Try it: filter Bread and use SUBTOTAL. The answer is ₦15,000. Clear the filter and verify ₦37,500. Always check that your formula answers the question you asked.',
  ],
  'data-analysis-beginners:m3/w3l1': [
    'Choose your question before choosing a chart. To compare products, use a bar or column chart: Bread revenue ₦15,000; Milk revenue ₦22,500. Start the numerical axis at zero and label the currency and categories.',
    'To show change over time, use a line chart with days in chronological order: Monday ₦11,000, Tuesday ₦13,000, Wednesday ₦13,500. Each point represents a daily total. A line between unrelated products would suggest an order that does not exist.',
    'A pie chart can show shares of a whole: Bread 40%, Milk 60%. For comparing their revenue, a bar chart is easier to read. A small table is also useful when readers need exact values.',
    'Use a clear title, readable labels and good contrast. Do not rely on colour alone. Avoid 3D decoration, missing units and misleadingly cropped bar-chart axes.',
    'An accurate insight is: milk generated ₦22,500 over three days, ₦7,500 more than bread. Daily revenue increased in the records, but three days do not predict a future trend or explain its cause. Revenue does not tell us profit without costs.',
    'Try it: comparing exam scores across subjects calls for a bar chart. Showing weekly study hours over a month calls for a line chart. State the question, choose the chart, label it and explain one finding with its limits.',
  ],
};
