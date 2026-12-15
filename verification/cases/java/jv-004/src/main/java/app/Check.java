package app;

public class Check {
    public static void main(String[] args) {
        double circle = Geometry.area(new Circle(2.0));
        if (Math.abs(circle - Math.PI * 4.0) > 1e-9) {
            throw new AssertionError("circle area: " + circle);
        }
        double square = Geometry.area(new Square(3.0));
        if (Math.abs(square - 9.0) > 1e-9) {
            throw new AssertionError("square area: " + square);
        }
        System.out.println("OK");
    }
}
