# modules/ranking

Ranking score among the professionals of the order's city (rating 40, response speed 30, opportunity share 30; a refused direct order counts as an answer, a missed direct deadline as the slowest one, never touching stars), first wave with the top 8, second wave after 2 h, and the metrics table refreshed every 15 minutes, and for one professional as soon as they get a review.

The adjusted rating (everyone starts near 4.0) only orders the lists. What people see is the real average, null without reviews: `shown-rating.ts`. In both each person counts once, with the average of the stars they gave (`modules/reviews`).
